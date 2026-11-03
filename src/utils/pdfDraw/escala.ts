/**
 * Escalas dos eixos e aritmética de apoio ao desenho (quantil, boxplot, reta).
 *
 * - `para` converte um valor BRUTO do dado em mm. `inicio` é a coordenada do MENOR
 *   valor e `fim` a do maior; `inverted` troca os dois (põe a 1ª colocação no alto).
 * - Escala log em potências de dez; com uma década só acrescenta 2× e 5×. Potência
 *   abaixo de 1 mostra as casas decimais que tem: 10^-2 como inteiro viraria "0", e
 *   eixo log começando em "0" mente.
 * - Limite declarado no eixo prevalece: percentual nunca vai numa janela estreita
 *   que exagere a diferença.
 * - Quantil de lista vazia é 0 (o desenho precisa de número). O resumo de caixa
 *   separa como extremos os pontos além de 1,5 amplitudes interquartis. A reta de
 *   mínimos quadrados é null sem variação no eixo x.
 */
import { decimalFixo } from "../format.ts";
import { quantilOrdenado } from "../stats.ts";
import type { ReportAxisSpec } from "../reportModel/index.ts";

type Tick = { valor: number; texto: string };

export type Escala = {
  min: number;
  max: number;
  log: boolean;
  para: (valor: number) => number;
  ticks: Tick[];
};

function passoAgradavel(bruto: number) {
  if (!Number.isFinite(bruto) || bruto <= 0) return 1;
  const expoente = Math.floor(Math.log10(bruto));
  const base = bruto / 10 ** expoente;
  const passo = base <= 1 ? 1 : base <= 2 ? 2 : base <= 5 ? 5 : 10;
  return passo * 10 ** expoente;
}

function decimaisDoPasso(passo: number, declarado?: number) {
  if (declarado !== undefined) return declarado;
  if (passo >= 10) return 0;
  if (passo >= 1) return 0;
  if (passo >= 0.1) return 1;
  return 2;
}

type Mapear = (bruto: number, min: number, max: number) => number;

function escalaLogaritmica(uteis: readonly number[], mapear: Mapear): Escala {
  const logs = uteis.map((valor) => Math.log10(valor));
  const minLog = Math.floor(Math.min(...(logs.length ? logs : [0])));
  const maxLog = Math.ceil(Math.max(...(logs.length ? logs : [1])));
  const baixo = minLog;
  const alto = maxLog === minLog ? minLog + 1 : maxLog;
  const textoLog = (valor: number, expoente: number) =>
    decimalFixo(valor, Math.max(0, -expoente));
  const ticks: Tick[] = [];
  for (let expoente = baixo; expoente <= alto; expoente += 1) {
    ticks.push({ valor: 10 ** expoente, texto: textoLog(10 ** expoente, expoente) });
  }
  if (ticks.length <= 2) {
    const extras: Tick[] = [];
    for (let expoente = baixo; expoente < alto; expoente += 1) {
      for (const fator of [2, 5]) {
        const valor = fator * 10 ** expoente;
        extras.push({ valor, texto: textoLog(valor, expoente) });
      }
    }
    ticks.push(...extras);
    ticks.sort((a, b) => a.valor - b.valor);
  }
  return {
    min: 10 ** baixo,
    max: 10 ** alto,
    log: true,
    para: (valor) => mapear(Math.log10(Math.max(valor, 10 ** baixo)), baixo, alto),
    ticks,
  };
}

function escalaLinear(
  uteis: readonly number[],
  axis: ReportAxisSpec,
  mapear: Mapear,
  alvoTicks: number,
): Escala {
  const bruttoMin = uteis.length ? Math.min(...uteis) : 0;
  const bruttoMax = uteis.length ? Math.max(...uteis) : 1;
  const passo = passoAgradavel(
    Math.abs((bruttoMax - bruttoMin) / Math.max(1, alvoTicks)) || 1,
  );
  let min = axis.min ?? Math.floor(bruttoMin / passo) * passo;
  let max = axis.max ?? Math.ceil(bruttoMax / passo) * passo;
  if (max === min) max = min + passo;
  if (axis.min !== undefined) min = axis.min;
  if (axis.max !== undefined) max = axis.max;
  const decimais = decimaisDoPasso(passo, axis.decimals);
  const ticks: Tick[] = [];
  for (let valor = min; valor <= max + passo / 2; valor += passo) {
    const arredondado = Math.round(valor / passo) * passo;
    ticks.push({ valor: arredondado, texto: decimalFixo(arredondado, decimais) });
  }
  return {
    min,
    max,
    log: false,
    para: (valor) => mapear(Math.min(Math.max(valor, min), max), min, max),
    ticks,
  };
}

export function criarEscala(
  valores: readonly number[],
  axis: ReportAxisSpec,
  { inicio, fim }: { inicio: number; fim: number },
  alvoTicks = 4,
): Escala {
  const log = axis.scale === "log10";
  const uteis = valores.filter(
    (valor) => Number.isFinite(valor) && (!log || valor > 0),
  );
  const mapear: Mapear = (bruto, min, max) => {
    const span = max - min || 1;
    const t = (bruto - min) / span;
    return axis.inverted ? fim - t * (fim - inicio) : inicio + t * (fim - inicio);
  };
  return log ? escalaLogaritmica(uteis, mapear) : escalaLinear(uteis, axis, mapear, alvoTicks);
}

export function noEixo(valor: number, escala: Escala) {
  return escala.log ? Math.log10(Math.max(valor, Number.MIN_VALUE)) : valor;
}

function quantil(ordenado: readonly number[], p: number): number {
  return quantilOrdenado(ordenado, p) ?? 0;
}

export type ResumoCaixa = {
  minimo: number;
  q1: number;
  mediana: number;
  q3: number;
  maximo: number;
  extremos: number[];
};

export function resumirCaixa(values: readonly number[]): ResumoCaixa | null {
  const ordenado = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (ordenado.length === 0) return null;
  const q1 = quantil(ordenado, 0.25);
  const mediana = quantil(ordenado, 0.5);
  const q3 = quantil(ordenado, 0.75);
  const amplitude = q3 - q1;
  const limiteBaixo = q1 - 1.5 * amplitude;
  const limiteAlto = q3 + 1.5 * amplitude;
  const dentro = ordenado.filter(
    (valor) => valor >= limiteBaixo && valor <= limiteAlto,
  );
  return {
    minimo: dentro.length ? dentro[0] : ordenado[0],
    q1,
    mediana,
    q3,
    maximo: dentro.length ? dentro[dentro.length - 1] : ordenado[ordenado.length - 1],
    extremos: ordenado.filter(
      (valor) => valor < limiteBaixo || valor > limiteAlto,
    ),
  };
}

export function reta(pontos: ReadonlyArray<{ x: number; y: number }>) {
  if (pontos.length < 2) return null;
  const n = pontos.length;
  const mediaX = pontos.reduce((soma, p) => soma + p.x, 0) / n;
  const mediaY = pontos.reduce((soma, p) => soma + p.y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const ponto of pontos) {
    sxy += (ponto.x - mediaX) * (ponto.y - mediaY);
    sxx += (ponto.x - mediaX) ** 2;
  }
  if (sxx === 0) return null;
  const inclinacao = sxy / sxx;
  return { inclinacao, intercepto: mediaY - inclinacao * mediaX };
}

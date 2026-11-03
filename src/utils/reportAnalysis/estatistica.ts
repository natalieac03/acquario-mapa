/**
 * Estatística de apoio do relatório: média, desvio, IQR, postos, Spearman e intervalo.
 * - Desvio padrão AMOSTRAL (n-1), null com menos de 2 pontos; a amplitude interquartil
 *   (Q3-Q1) é a dispersão robusta a valor extremo.
 * - Postos 1-based com EMPATE por posto médio: taxas arredondadas a uma casa repetem valor
 *   em dezenas de municípios, e sem posto médio a ordem de leitura do arquivo decidiria os
 *   postos e o coeficiente mudaria a cada regravação do JSON.
 * - Spearman é o Pearson sobre os POSTOS; com postos médios a fórmula abreviada
 *   1 - 6Σd²/n(n²-1) não vale. null com menos de 2 pontos ou sem variação de postos.
 * - Intervalo de 95% pela transformação z de Fisher; null com menos de 4 municípios (n-3
 *   zera ou fica negativo) e com |coeficiente| = 1 (diverge): o relatório publica então o
 *   coeficiente sem intervalo, nunca um intervalo falso.
 * - CorrelationResult: `n` são os pares completos e `semPar` o resto do universo; eixo em
 *   log10 é sinalizado; com n < PEARSON_MIN_N nenhum coeficiente é publicado.
 */
import { pearson } from "../candidateStats/index.ts";
import { quantil } from "../stats.ts";

export function media(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((soma, valor) => soma + valor, 0) / values.length;
}

export function desvioPadrao(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const centro = media(values) as number;
  const soma = values.reduce(
    (total, valor) => total + (valor - centro) ** 2,
    0,
  );
  return Math.sqrt(soma / (values.length - 1));
}

export function amplitudeInterquartil(values: readonly number[]): number | null {
  const q1 = quantil(values, 0.25);
  const q3 = quantil(values, 0.75);
  if (q1 === null || q3 === null) return null;
  return q3 - q1;
}

export function postosComEmpate(values: readonly number[]): number[] {
  const ordem = values
    .map((valor, indice) => ({ valor, indice }))
    .sort((a, b) => a.valor - b.valor);
  const postos = new Array<number>(values.length);
  let i = 0;
  while (i < ordem.length) {
    let j = i;
    while (j + 1 < ordem.length && ordem[j + 1].valor === ordem[i].valor) {
      j += 1;
    }
    const postoMedio = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) postos[ordem[k].indice] = postoMedio;
    i = j + 1;
  }
  return postos;
}

export function spearman(
  points: ReadonlyArray<{ x: number; y: number }>,
): number | null {
  if (points.length < 2) return null;
  const px = postosComEmpate(points.map((ponto) => ponto.x));
  const py = postosComEmpate(points.map((ponto) => ponto.y));
  return pearson(px.map((x, indice) => ({ x, y: py[indice] })));
}

export type CorrelationInterval = {
  inferior: number;
  superior: number;
  nivel: number;
  metodo: string;
};

export type CorrelationResult = {
  n: number;
  semPar: number;
  pearson: number | null;
  pearsonIntervalo: CorrelationInterval | null;
  spearman: number | null;
  spearmanIntervalo: CorrelationInterval | null;
  logScale: boolean;
  amostraInsuficiente: boolean;
};

const NIVEL_CONFIANCA = 0.95;

const Z_975 = 1.959963985;

export function intervaloFisher(
  coeficiente: number | null,
  n: number,
  erroPadrao: (rho: number) => number,
  metodo: string,
): CorrelationInterval | null {
  if (coeficiente === null || n < 4 || Math.abs(coeficiente) >= 1) return null;
  const z = Math.atanh(coeficiente);
  const erro = erroPadrao(coeficiente);
  if (!Number.isFinite(erro) || erro <= 0) return null;
  return {
    inferior: Math.tanh(z - Z_975 * erro),
    superior: Math.tanh(z + Z_975 * erro),
    nivel: NIVEL_CONFIANCA,
    metodo,
  };
}

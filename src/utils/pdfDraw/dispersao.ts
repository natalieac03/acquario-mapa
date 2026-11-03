/**
 * Gráfico de dispersão do PDF (um ponto por município).
 *
 * - Raio pela RAIZ do peso: é a área que o olho compara, não o raio.
 * - A reta de tendência vai por baixo dos pontos: ela é contexto, o município é o
 *   dado. Cada ponto tem anel claro, que mantém legíveis vizinhos que se tocam.
 * - Rótulo direto só onde CABE e não encosta em outro.
 */
import type { ReportAxisSpec, ReportScatterPoint } from "../reportModel/index.ts";
import { criarEscala, noEixo, reta, type Escala } from "./escala.ts";
import { type Caixa, FIO, type Pincel, TRACO_DADO, T_MARCA, desenharMoldura } from "./layout.ts";
import { preencher, tracar } from "./primitivas.ts";
import { definirTexto, toPdfText } from "./texto.ts";

type SpecDaDispersao = {
  points: readonly ReportScatterPoint[];
  x: ReportAxisSpec;
  y: ReportAxisSpec;
  tendencia?: boolean;
};

type Escalas = { x: Escala; y: Escala };

function criarRaio(points: readonly ReportScatterPoint[], mini: boolean) {
  const pesos = points.map((ponto) => ponto.weight ?? 0).filter((peso) => peso > 0);
  const pesoMaximo = pesos.length ? Math.max(...pesos) : 0;
  const raioMin = mini ? 0.45 : 0.8;
  const raioMax = mini ? 1.1 : 2.4;
  return (peso: number | null | undefined) => {
    if (!peso || pesoMaximo <= 0) return raioMin;
    return raioMin + (raioMax - raioMin) * Math.sqrt(peso / pesoMaximo);
  };
}

function desenharEixos(
  pincel: Pincel,
  plot: Caixa,
  { spec, escalas, mini }: { spec: SpecDaDispersao; escalas: Escalas; mini: boolean },
) {
  const { doc, tema } = pincel;
  desenharMoldura(pincel, plot, {
    x: mini ? undefined : { escala: escalas.x, axis: spec.x },
    y: mini ? undefined : { escala: escalas.y, axis: spec.y },
  });
  if (mini) {
    tracar(doc, tema.linha, FIO);
    doc.line(plot.x, plot.y + plot.altura, plot.x + plot.largura, plot.y + plot.altura);
    doc.line(plot.x, plot.y, plot.x, plot.y + plot.altura);
  }
}

function desenharTendencia({ doc, tema }: Pincel, spec: SpecDaDispersao, escalas: Escalas, mini: boolean) {
  const { x: escalaX, y: escalaY } = escalas;
  const ajuste = reta(spec.points.map((ponto) => ({ x: noEixo(ponto.x, escalaX), y: ponto.y })));
  if (!ajuste) return;
  const de = noEixo(escalaX.min, escalaX);
  const ate = noEixo(escalaX.max, escalaX);
  const yDe = ajuste.intercepto + ajuste.inclinacao * de;
  const yAte = ajuste.intercepto + ajuste.inclinacao * ate;
  const dentro = (valor: number) => Math.min(Math.max(valor, escalaY.min), escalaY.max);
  tracar(doc, tema.rampa[2], mini ? 0.35 : TRACO_DADO);
  doc.line(
    escalaX.para(escalaX.min),
    escalaY.para(dentro(yDe)),
    escalaX.para(escalaX.max),
    escalaY.para(dentro(yAte)),
  );
}

function desenharPontos(
  { doc, tema }: Pincel,
  spec: SpecDaDispersao,
  escalas: Escalas,
  { raio, mini }: { raio: ReturnType<typeof criarRaio>; mini: boolean },
) {
  for (const ponto of spec.points) {
    if (!Number.isFinite(ponto.x) || !Number.isFinite(ponto.y)) continue;
    if (escalas.x.log && ponto.x <= 0) continue;
    preencher(doc, tema.rampa[0]);
    tracar(doc, tema.branco, mini ? 0.15 : 0.3);
    doc.circle(escalas.x.para(ponto.x), escalas.y.para(ponto.y), raio(ponto.weight), "FD");
  }
}

type Retangulo = [number, number, number, number];

function colide(caixa: Retangulo, ocupados: readonly Retangulo[]) {
  return ocupados.some(
    (outra) => caixa[0] < outra[2] && caixa[2] > outra[0] && caixa[1] < outra[3] && caixa[3] > outra[1],
  );
}

function desenharRotulos(
  { doc, tema }: Pincel,
  plot: Caixa,
  { spec, escalas, raio }: { spec: SpecDaDispersao; escalas: Escalas; raio: ReturnType<typeof criarRaio> },
) {
  definirTexto(doc, T_MARCA, tema.tinta);
  const ocupados: Retangulo[] = [];
  for (const ponto of spec.points) {
    if (!ponto.callout) continue;
    if (escalas.x.log && ponto.x <= 0) continue;
    const cx = escalas.x.para(ponto.x);
    const cy = escalas.y.para(ponto.y);
    const r = raio(ponto.weight);
    const texto = toPdfText(ponto.label);
    const largura = doc.getTextWidth(texto);
    const cabeDireita = cx + r + 1.4 + largura <= plot.x + plot.largura;
    const x1 = cabeDireita ? cx + r + 1.4 : cx - r - 1.4 - largura;
    if (x1 < plot.x) continue;
    const caixa: Retangulo = [x1 - 1, cy - 2.2, x1 + largura + 1, cy + 1.8];
    if (colide(caixa, ocupados)) continue;
    ocupados.push(caixa);
    doc.text(texto, x1, cy + 0.8);
  }
}

export function desenharDispersao(pincel: Pincel, plot: Caixa, spec: SpecDaDispersao, mini = false) {
  const alvo = mini ? 2 : 4;
  const escalas: Escalas = {
    x: criarEscala(spec.points.map((ponto) => ponto.x), spec.x, { inicio: plot.x, fim: plot.x + plot.largura }, alvo),
    y: criarEscala(spec.points.map((ponto) => ponto.y), spec.y, { inicio: plot.y + plot.altura, fim: plot.y }, alvo),
  };
  desenharEixos(pincel, plot, { spec, escalas, mini });
  const raio = criarRaio(spec.points, mini);
  if (spec.tendencia !== false) desenharTendencia(pincel, spec, escalas, mini);
  desenharPontos(pincel, spec, escalas, { raio, mini });
  if (!mini) desenharRotulos(pincel, plot, { spec, escalas, raio });
}

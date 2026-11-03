/**
 * Constantes do espectro: blocos, métricas, paletas e faixas do deslocamento.
 * - Índice: divergente de cinco passos, violeta (esquerda) <-> ocre (direita), centro
 *   cinza de croma ~0,01 ("sem predominância"). Fora do par vermelho-azul e das cores
 *   dos partidos para não sugerir sigla; violeta e ocre se separam pelo eixo
 *   azul-amarelo, preservado na daltonia vermelho-verde: ΔE ≥ 16 (OKLab ×100) par a par
 *   sob protanopia e deuteranopia, e ≥ 3:1 de contraste sobre o painel escuro.
 * - Deslocamento: paleta divergente própria (mesmos polos, outros passos) para os dois
 *   mapas não se confundirem. Validada sobre #070d0d: pior par #b96712<->#e2a45c com ΔE
 *   16,6 (deuteranopia) e 17,0 (normal), piso 15, todos ≥ 3:1; o centro #eae8e3 fica a
 *   ΔE ~31 do cinza de "sem dado" (#788382): estabilidade nunca parece ausência.
 * - Faixas do deslocamento absolutas, simétricas e fixas na escala 0-10; a central
 *   (−0,25 a +0,25) lê como estabilidade.
 */
import type { SpectrumBlock, SpectrumMetricId } from "../../types/spectrum";

export const SPECTRUM_BLOCKS: SpectrumBlock[] = ["left", "center", "right"];

export const SPECTRUM_BLOCK_LABELS: Record<SpectrumBlock, string> = {
  left: "Esquerda",
  center: "Centro",
  right: "Direita",
};

export const SPECTRUM_COLORS = [
  "#7a52b8",
  "#b0a0da",
  "#eae8e3",
  "#e2ab68",
  "#bd6f1e",
] as const;

export const SPECTRUM_SHIFT_COLORS = [
  "#8a5cd0",
  "#bda9e6",
  "#eae8e3",
  "#e2a45c",
  "#b96712",
] as const;

export const SPECTRUM_SHIFT_THRESHOLDS = [-1, -0.25, 0.25, 1] as const;

export function getSpectrumMetricColors(metricId: SpectrumMetricId) {
  return metricId === "shift" ? SPECTRUM_SHIFT_COLORS : SPECTRUM_COLORS;
}

export const SPECTRUM_METRICS: Array<{
  id: SpectrumMetricId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: "index",
    label: "Índice ideológico ponderado",
    shortLabel: "Índice 0–10",
    description:
      "Média das notas dos partidos votados no município, ponderada pelos votos que cada um recebeu.",
  },
  {
    id: "shift",
    label: "Deslocamento do índice",
    shortLabel: "Deslocamento",
    description:
      "Índice do pleito analisado menos o índice do pleito de comparação, em pontos da escala 0–10. Positivo = moveu para a direita.",
  },
  {
    id: "left",
    label: "Participação da esquerda",
    shortLabel: "% esquerda",
    description: "Percentual dos votos com nota que foram para partidos do bloco de esquerda.",
  },
  {
    id: "center",
    label: "Participação do centro",
    shortLabel: "% centro",
    description: "Percentual dos votos com nota que foram para partidos do bloco de centro.",
  },
  {
    id: "right",
    label: "Participação da direita",
    shortLabel: "% direita",
    description: "Percentual dos votos com nota que foram para partidos do bloco de direita.",
  },
  {
    id: "coverage",
    label: "Cobertura do índice",
    shortLabel: "% coberto",
    description:
      "Percentual dos votos do município que caíram em partidos com nota no survey aplicado.",
  },
];

const EMPTY_BLOCK_VOTES: Record<SpectrumBlock, number> = {
  left: 0,
  center: 0,
  right: 0,
};

export function emptyBlocks(): Record<SpectrumBlock, number> {
  return { ...EMPTY_BLOCK_VOTES };
}

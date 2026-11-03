/**
 * Base da janela "Estatísticas": overlay de tela inteira, carregado por React.lazy no App
 * para que os quatro snapshots só baixem quando alguém abre a janela. A aritmética mora em
 * utils/candidateStats/; aqui é só composição visual (classes do módulo CSS, cores, formatos).
 *
 * - Dados "pendente": a janela mostra o estado vazio com a instrução do gerar_dados.sh e
 *   nunca quebra. Sem o socioeconômico, renda, PIB, densidade, saneamento, escolarização e
 *   população ficam null no perfil e o motor não oferece esses indicadores; nada entra zerado.
 * - Cores municipal × federal/estadual validadas sobre a superfície BRANCA: ΔE 26,9 em
 *   deutan e 33,7 normal (pisos 8/15), >= 3:1 de contraste. O cargo está escrito sob cada
 *   barra e há legenda: a cor não é a única identidade.
 * - columnPath: topo arredondado (4px) e base reta, a mesma spec das demais colunas.
 * - Os dois PDFs convivem: completo (um capítulo por indicador) e resumido (8 ou 9 páginas).
 */
import { ageStructureDataset, candidateDataset, electorateDataset, literacyDataset, socioeconomicDataset } from "../../data";
import type { StatsIndicatorSource } from "../../types/candidate/index.ts";
import estilos from "./StatsWindow.module.css";
import { classesDoModulo } from "../../utils/classes";

export const classe = classesDoModulo(estilos);

export const dataset = candidateDataset;

export const electorateSource = electorateDataset;

export const indicatorSource: StatsIndicatorSource = {
  electorate: electorateDataset,
  age: ageStructureDataset,
  literacy: literacyDataset,
  socioeconomic:
    socioeconomicDataset,
};

export const RANKING_SIZE = 15;

export const COR_MUNICIPAL = "#2a78d6";

export const COR_FEDERAL = "#c1121f";

export function columnPath(x: number, y: number, width: number, height: number) {
  const r = Math.min(4, height, width / 2);
  const base = y + height;
  return [
    `M ${x} ${base}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    `L ${x + width - r} ${y}`,
    `Q ${x + width} ${y} ${x + width} ${y + r}`,
    `L ${x + width} ${base}`,
    "Z",
  ].join(" ");
}

export type StatsView = "overview" | string;

export type FormatoExport = "excel" | "pdfResumido" | "pdfCompleto";

export const ROTULO_FORMATO: Record<FormatoExport, string> = {
  excel: "Excel",
  pdfResumido: "PDF resumido",
  pdfCompleto: "PDF completo",
};

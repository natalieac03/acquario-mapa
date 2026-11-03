/**
 * Monta o MODELO dos relatórios da janela "Estatísticas" (capa, cartões,
 * tabelas, omissões). Nada aqui conhece exceljs ou jsPDF: `exportExcel.ts` e
 * `exportPdf.ts` traduzem o modelo em arquivo.
 *
 * Cada visão exporta o RECORTE VISÍVEL: a geral leva a trajetória inteira, a
 * de um pleito leva aquele pleito, a "Geral" leva o crescimento do grupo.
 */
export { omissaoDatasetPendente } from "./base.ts";
export { buildGrowthReport, buildGrowthTable } from "./crescimento.ts";
export { buildContestReport } from "./pleito.ts";
export { buildIndicatorTable, buildOutlierTable, buildQuadrantTable } from "./tabelasDoIndicador.ts";
export { buildConcentrationTable, buildExclusionTable, buildMunicipiosTable, buildResumoTable } from "./tabelasDoPleito.ts";
export { buildTrajectoryReport, buildTrajectoryTable } from "./trajetoria.ts";

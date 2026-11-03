/**
 * MOTOR DE ANÁLISE do relatório (re-exportações): a estatística e o texto que saem do dado.
 * Roda sobre o `reportDataset` COMPLETO (reportDataset.ts), nunca sobre o recorte da tela:
 * `activeViewFilter` só escolhe qual indicador vem primeiro e qual recebe destaque.
 *   1. VOCABULÁRIO. Nada aqui diz causa, impacto, influência, preferência, determinou ou
 *      provocou. Entre indicador municipal e percentual de votos há ASSOCIAÇÃO, e entre
 *      CIDADES, não entre pessoas. Um teste varre todo texto gerado e falha se uma dessas
 *      palavras aparecer;
 *   2. AUSÊNCIA É AUSÊNCIA. Município sem denominador não entra valendo zero: fica fora,
 *      contado e declarado. Indicador sem dado suficiente vira omissão com motivo;
 *   3. CRITÉRIO DECLARADO. Todo corte está no código, no tipo e no relatório. Nenhum
 *      número mágico.
 * `mediana` mora em stats.ts e segue exportada daqui para quem já a importava.
 */
export { buildReportAnalysis, collectAnalysisTexts, type ReportAnalysis } from "./analise.ts";
export { type OutlierAnalysis, type OutlierMunicipality } from "./atipicos.ts";
export { classifyAssociation, formatAssociationCoefficient, type AssociationClassification, type AssociationDirection, type AssociationStrength } from "./classificacao.ts";
export { buildConcentration, type ConcentrationAnalysis, type ConcentrationPoint } from "./concentracao.ts";
export { postosComEmpate, spearman, type CorrelationInterval, type CorrelationResult } from "./estatistica.ts";
export { type GroupComparison, type GroupId, type GroupStats } from "./grupos.ts";
export { analyzeIndicator, type IndicatorAnalysis } from "./indicador.ts";
export { type Quadrant, type QuadrantAnalysis, type QuadrantId, type QuadrantMunicipality } from "./quadrantes.ts";
export { RESSALVAS_OBRIGATORIAS, RESSALVA_CAUSALIDADE, RESSALVA_DADO_AGREGADO } from "./ressalvas.ts";
export { buildExecutiveSummary, type ExecutiveSummary } from "./resumo.ts";
export { mediana } from "../stats.ts";

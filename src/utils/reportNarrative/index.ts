/**
 * O RELATÓRIO ANALÍTICO em seções: a projeção que o PDF imprime (`doc.tables`
 * continua sendo a projeção da planilha).
 *
 * Três regras:
 * 1. NADA É RECALCULADO. Coeficiente, classificação, mediana de grupo,
 *    quadrante, atípico e resumo vêm prontos de `reportAnalysis`; gráfico que
 *    precisa dos pontos usa o `corte` publicado pelo motor, nunca um critério
 *    novo;
 * 2. O FILTRO DA TELA NÃO LIMITA NADA: chega resolvido em
 *    `analysis.indicadores` como ORDEM e `destaque`. Todo indicador com dado
 *    ganha seção e o título do documento é sempre geral;
 * 3. AUSÊNCIA É AUSÊNCIA. Município sem valor não vira ponto, barra nem zero:
 *    é contado, marcado como sem-dado e declarado por escrito.
 */
export { MAX_LINHAS_RANKING } from "./apoio.ts";
export { buildContestSections } from "./completo.ts";
export { MAX_CAPITULOS_RESUMIDO, buildContestSummarySections, selecionarIndicadoresResumidos } from "./resumido.ts";

/**
 * Primitivas de desenho do PDF: tipografia, tema visual e gráficos em VETOR.
 * Nenhuma página vira imagem: o texto segue pesquisável e o arquivo fica em dezenas
 * de kB. Disciplinas de desenho:
 * 1. AUSÊNCIA NÃO É ZERO: município sem valor não recebe ponto nem barra; é contado
 *    e declarado em cinza (`MISSING_DATA_COLOR`, o do mapa) ao lado;
 * 2. uma matiz só (a cor principal) em três passos de luminosidade, que sobrevive à
 *    impressão em preto e branco. Os quatro quadrantes têm a mesma superfície: o
 *    dado ali é a contagem, e uma cor por célula inventaria uma escala;
 * 3. nenhum eixo mudo: rótulo, unidade e escala escritos; escala log declarada;
 * 4. toda etiqueta é MEDIDA (`getTextWidth`) antes de ser escrita; a que não cabe
 *    fora da barra não é escrita por cima dela;
 * 5. `chart.description` é obrigatório e sai impresso abaixo do desenho: o gráfico
 *    nunca é a única forma de ler.
 */
export { resumirCaixa, type ResumoCaixa } from "./escala.ts";
export { desenharGrafico } from "./grafico.ts";
export { medirGrafico } from "./layout.ts";
export { COR_PRINCIPAL_PADRAO, TEMA_PADRAO, criarTemaPdf, hexToRgb, misturar, type PdfTheme, type RGB } from "./tema.ts";
export { definirTexto, encurtar, escreverVertical, paragrafo, quebrar, toPdfText } from "./texto.ts";

/**
 * Seções da VERSÃO RESUMIDA, na ordem de leitura: mesmos dados e regras da completa; o
 * que fica de fora é declarado na capa, na tabela comparativa e na metodologia, com a
 * régua escrita (ela tem de ir no documento) e o ponteiro para a versão completa.
 * - TETO de cinco capítulos de cerca de meia página. O teto não esconde indicador: os de
 *   fora seguem na tabela comparativa, e o documento publica quantos passariam sem teto.
 * - SELEÇÃO: primeiro o indicador em DESTAQUE (o `activeViewFilter`, que só ocupa a
 *   primeira vaga, sem mudar universo, tabela de indicadores nem título); depois os de
 *   MAIOR MÓDULO do Spearman (associação negativa forte vale tanto quanto positiva) entre
 *   os que o motor não classificou "sem associação clara" (o corte é o do motor, não um
 *   novo). Empate: mais municípios cruzados e, depois, nome, para o arquivo sair igual.
 * - Escopo: curto na capa e inteiro na metodologia, da MESMA função e dos MESMOS números.
 *   Território, cruzamentos e comparativo só existem com recorte territorial.
 */
import type { CandidateContest } from "../../types/candidate/index.ts";
import { formatInteger } from "../electorate.ts";
import { formatAssociationCoefficient, type IndicatorAnalysis, type ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import type { ReportSection, ReportSource } from "../reportModel/index.ts";
import { secaoCapa } from "./capa.ts";
import { secaoComparativaResumida, secaoCruzamentosResumida } from "./cruzamentosResumidos.ts";
import { secaoMetodologiaResumida } from "./metodologiaResumida.ts";
import { secaoTerritorioResumida } from "./territorioResumido.ts";

export const MAX_CAPITULOS_RESUMIDO = 5;

export function selecionarIndicadoresResumidos(
  indicadores: readonly IndicatorAnalysis[],
  teto: number = MAX_CAPITULOS_RESUMIDO,
): IndicatorAnalysis[] {
  const destaque = indicadores.filter((item) => item.destaque);
  const demais = indicadores
    .filter(
      (item) =>
        !item.destaque &&
        item.classificacao.coeficiente !== null &&
        item.classificacao.direction !== "sem associação clara",
    )
    .sort((a, b) => {
      const forcaA = Math.abs(a.classificacao.coeficiente as number);
      const forcaB = Math.abs(b.classificacao.coeficiente as number);
      if (forcaB !== forcaA) return forcaB - forcaA;
      if (b.correlacao.n !== a.correlacao.n) return b.correlacao.n - a.correlacao.n;
      return a.indicator.metric.label.localeCompare(
        b.indicator.metric.label,
        "pt-BR",
      );
    });
  return [...destaque, ...demais].slice(0, Math.max(0, teto));
}

function forcaPorExtenso(item: IndicatorAnalysis): string {
  return item.classificacao.coeficiente === null
    ? "sem coeficiente calculado"
    : formatAssociationCoefficient(
        Math.abs(item.classificacao.coeficiente),
      );
}

function criterioDosCapitulos(input: {
  selecionados: readonly IndicatorAnalysis[];
  elegiveis: number;
  analisados: number;
  temDestaque: boolean;
}): string {
  const { selecionados, analisados, temDestaque } = input;
  const foraDoCapitulo = Math.max(0, analisados - selecionados.length);
  const porForca = selecionados.filter((item) => !item.destaque);
  const faixa =
    porForca.length === 0
      ? " Nenhum indicador deste recorte passou desse corte, então nenhuma vaga foi preenchida por força de associação."
      : ` Neste recorte, ${formatInteger(input.elegiveis)} ${input.elegiveis === 1 ? "indicador passou" : "indicadores passaram"} desse corte, e os escolhidos vão do coeficiente ${forcaPorExtenso(porForca[0])} ao ${forcaPorExtenso(porForca[porForca.length - 1])}, em módulo.`;
  return (
    `Régua desta versão, aplicada sem exceção: no máximo ${formatInteger(MAX_CAPITULOS_RESUMIDO)} indicadores ganham capítulo próprio. ` +
    (temDestaque
      ? "A primeira vaga é do indicador que estava selecionado na tela quando o relatório foi gerado — é a única coisa que a tela decide aqui, e ela não tira nenhum indicador da tabela comparativa nem muda um número deste documento. "
      : "Nenhum indicador estava selecionado na tela quando o relatório foi gerado, então todas as vagas foram por força de associação. ") +
    "As demais vagas vão para os de maior módulo do coeficiente de Spearman entre os que têm associação classificada, isto é, os que passam do corte de classificação declarado na metodologia; " +
    "abaixo desse corte um capítulo gastaria uma página para dizer que não há associação a ler. " +
    "Empate se desfaz pelo número de municípios cruzados e, persistindo, pela ordem alfabética." +
    faixa +
    ` ${formatInteger(analisados)} indicadores foram analisados neste recorte e ${formatInteger(selecionados.length)} ganharam capítulo próprio: ` +
    (foraDoCapitulo === 0
      ? "nenhum ficou sem capítulo nesta versão."
      : `os outros ${formatInteger(foraDoCapitulo)} aparecem na tabela de resumo comparativo desta versão, com o mesmo coeficiente e o mesmo número de municípios, e têm capítulo inteiro na versão completa deste relatório.`)
  );
}

function avisoDeEscopoResumido(input: {
  selecionados: readonly IndicatorAnalysis[];
  analisados: number;
  catalogo: number;
  detalhado: boolean;
}): { title: string; text: string } {
  const foraDoCapitulo = Math.max(0, input.analisados - input.selecionados.length);
  const contagem =
    `Este documento analisou ${formatInteger(input.analisados)} indicadores dos ${formatInteger(input.catalogo)} do catálogo e deu capítulo próprio a ${formatInteger(input.selecionados.length)} deles; ` +
    `${foraDoCapitulo === 0 ? "nenhum ficou sem capítulo" : `${formatInteger(foraDoCapitulo)} ficaram sem capítulo`} nesta versão. ` +
    "Os que ficaram de fora não sumiram: estão na tabela de resumo comparativo, com direção, coeficiente e número de municípios.";
  return {
    title: "Esta é a versão resumida — o que ela não traz",
    text: input.detalhado
      ? `${contagem} ` +
        "O capítulo inteiro de cada indicador — dispersão grande, comparação de grupos, municípios atípicos e quadrantes —, os quatro recortes do território e os três rankings municipais estão na VERSÃO COMPLETA deste relatório. " +
        "A base municipal linha a linha está na pasta de trabalho em Excel e no CSV. " +
        "O critério que escolheu os capítulos está logo abaixo e não depende de quem lê."
      : `${contagem} O capítulo inteiro de cada indicador, os quatro recortes do território e os rankings municipais estão na VERSÃO COMPLETA; a base município a município, na pasta em Excel e no CSV. O critério de escolha dos capítulos está na página de metodologia.`,
  };
}

type EntradaDoResumido = {
  contest: CandidateContest;
  reportDataset: ReportDataset;
  analysis: ReportAnalysis;
  generatedAt: Date;
  fonteEleitoral: ReportSource;
};

function recorteDoResumido({ reportDataset, analysis }: EntradaDoResumido) {
  const territorial = !reportDataset.municipal && reportDataset.municipios.length > 1;
  const selecionados = territorial
    ? selecionarIndicadoresResumidos(analysis.indicadores)
    : [];
  const elegiveis = territorial
    ? selecionarIndicadoresResumidos(
        analysis.indicadores,
        analysis.indicadores.length,
      ).filter((item) => !item.destaque).length
    : 0;
  const criterio = criterioDosCapitulos({
    selecionados,
    elegiveis,
    analisados: analysis.indicadores.length,
    temDestaque: selecionados.some((item) => item.destaque),
  });
  const escopo = {
    selecionados,
    analisados: analysis.indicadores.length,
    catalogo: reportDataset.indicadores.length,
  };
  return {
    territorial,
    selecionados,
    criterio,
    avisoDaCapa: avisoDeEscopoResumido({ ...escopo, detalhado: false }),
    avisoDaMetodologia: avisoDeEscopoResumido({ ...escopo, detalhado: true }),
  };
}

function secoesTerritoriais(
  input: EntradaDoResumido,
  recorte: ReturnType<typeof recorteDoResumido>,
): ReportSection[] {
  const { reportDataset, analysis } = input;
  const { selecionados, criterio } = recorte;
  if (!recorte.territorial) return [];
  return [
    secaoTerritorioResumida({ reportDataset, analysis, fonteEleitoral: input.fonteEleitoral }),
    ...(selecionados.length > 0
      ? [secaoCruzamentosResumida({ selecionados, reportDataset, criterio })]
      : []),
    ...(analysis.indicadores.length > 0
      ? [secaoComparativaResumida({ analysis, reportDataset, selecionados })]
      : []),
  ];
}

export function buildContestSummarySections(input: EntradaDoResumido): ReportSection[] {
  const { reportDataset, analysis } = input;
  const recorte = recorteDoResumido(input);
  return [
    secaoCapa({ ...input, avisoDeVersao: recorte.avisoDaCapa }),
    ...secoesTerritoriais(input, recorte),
    secaoMetodologiaResumida({
      contest: input.contest,
      reportDataset,
      analysis,
      selecionados: recorte.selecionados,
      criterio: recorte.criterio,
      aviso: recorte.avisoDaMetodologia,
      fonteEleitoral: input.fonteEleitoral,
    }),
  ];
}

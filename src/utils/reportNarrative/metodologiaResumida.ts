/**
 * Metodologia enxuta da versão RESUMIDA: convenções, critério de seleção dos capítulos e
 * o aviso de escopo; os cruzamentos omitidos vêm antes das fontes. Como na completa, a
 * tabela longa fecha a seção: a metodologia não cabe em uma página e a última folha
 * terminaria em quatro linhas de link.
 */
import type { CandidateContest } from "../../types/candidate/index.ts";
import { ESTADO } from "../../config/estado.ts";
import { getOfficeLabel } from "../candidate.ts";
import { formatInteger } from "../electorate.ts";
import type { IndicatorAnalysis, ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import type { ReportBlock, ReportSection, ReportSource } from "../reportModel/index.ts";
import { CONVENCOES, fontesUnicas, inteiro } from "./apoio.ts";
import { tabelaCatalogoIndicadores } from "./metodologia.ts";

type EntradaDaMetodologiaResumida = {
  contest: CandidateContest;
  reportDataset: ReportDataset;
  analysis: ReportAnalysis;
  selecionados: readonly IndicatorAnalysis[];
  criterio: string;
  aviso: { title: string; text: string };
  fonteEleitoral: ReportSource;
};

function camposDoRecorteResumido(input: EntradaDaMetodologiaResumida): ReportBlock {
  const { contest, reportDataset, analysis, selecionados } = input;
  return {
    kind: "campos",
    colunas: 3,
    items: [
      {
        label: "Unidade territorial",
        value: `Município (código IBGE) · ${ESTADO.nome} (${ESTADO.uf})`,
      },
      {
        label: "Eleição",
        value: `${reportDataset.electionYear} · ${getOfficeLabel(contest)} · ${reportDataset.round}º turno`,
      },
      {
        label: "Métrica eleitoral principal",
        value:
          "Percentual dos votos válidos do município que foram da candidatura",
      },
      {
        label: "Municípios com voto apurado",
        value: inteiro(reportDataset.municipios.length),
      },
      {
        label: "Municípios no universo analítico",
        value: `${formatInteger(reportDataset.analiticos.length)} (com denominador apurado)`,
      },
      {
        label: "Municípios excluídos da análise",
        value: `${formatInteger(analysis.municipiosExcluidos)} (sem total de válidos apurado)`,
      },
      {
        label: "Indicadores analisados",
        value: `${formatInteger(analysis.indicadores.length)} de ${formatInteger(reportDataset.indicadores.length)} do catálogo`,
      },
      {
        label: "Indicadores com capítulo próprio",
        value: `${formatInteger(selecionados.length)} de ${formatInteger(analysis.indicadores.length)} analisados`,
      },
    ],
  };
}

function blocosDeOmissoesEFontes(input: EntradaDaMetodologiaResumida): ReportBlock[] {
  const { reportDataset, analysis } = input;
  const unicos = fontesUnicas(
    input.fonteEleitoral,
    reportDataset.indicadores.map((item) => item.indicator),
  );
  const blocks: ReportBlock[] = [];
  if (analysis.omissoes.length > 0) {
    blocks.push({ kind: "subtitulo", text: "Cruzamentos não realizados" });
    blocks.push({
      kind: "lista",
      items: analysis.omissoes.map(
        (omissao) => `${omissao.title}: ${omissao.reason}`,
      ),
    });
  }
  if (unicos.length > 0) {
    blocks.push({ kind: "subtitulo", text: "Fontes, com endereço clicável" });
    blocks.push({ kind: "links", items: unicos });
  }
  return blocks;
}

export function secaoMetodologiaResumida(input: EntradaDaMetodologiaResumida): ReportSection {
  const { reportDataset, analysis } = input;
  return {
    id: "metodologia",
    title: "Metodologia e fontes",
    subtitle:
      "Como cada número desta versão foi obtido, o que ela recortou e o que ela não permite afirmar.",
    startsNewPage: true,
    blocks: [
      { kind: "aviso", title: input.aviso.title, text: input.aviso.text },
      camposDoRecorteResumido(input),
      { kind: "subtitulo", text: "Critério de seleção dos capítulos" },
      { kind: "paragrafo", text: input.criterio },
      { kind: "subtitulo", text: "Método de correlação" },
      {
        kind: "paragrafo",
        text:
          analysis.indicadores[0]?.classificacao.criterio ??
          "Sem indicador com dado suficiente neste recorte, nenhum coeficiente foi calculado.",
      },
      { kind: "subtitulo", text: "Tratamento de dados ausentes" },
      {
        kind: "lista",
        items: [
          "Município sem total de votos válidos apurado fica fora de toda correlação e continua contado no total de votos e na curva de concentração; município sem valor de um indicador fica fora daquele cruzamento e é contado na legenda de sem-dado do gráfico.",
          analysis.notaExclusoes ||
            "Nenhum município do recorte ficou fora da análise por falta de denominador.",
        ],
      },
      { kind: "subtitulo", text: "Limitações" },
      { kind: "lista", items: analysis.ressalvas },
      { kind: "subtitulo", text: "Convenções deste documento" },
      { kind: "lista", items: CONVENCOES },
      ...blocosDeOmissoesEFontes(input),
      { kind: "subtitulo", text: "Indicadores incluídos e declarados" },
      { kind: "tabela", table: tabelaCatalogoIndicadores(reportDataset) },
    ],
  };
}

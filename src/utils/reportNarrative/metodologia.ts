/**
 * Metodologia da versão completa: convenções, critérios do motor (ausentes, grupos,
 * correlação, atípicos, concentração), fontes com endereço e cruzamentos omitidos.
 * A tabela do catálogo traz TODO INDICADOR com a sua situação, a mesma nas duas versões:
 * indicador sem dado no recorte aparece declarado, com o motivo, em vez de sumir em
 * silêncio. Ela vai no fim, para o documento não terminar numa página com quatro linhas
 * de link.
 */
import type { CandidateContest } from "../../types/candidate/index.ts";
import { ESTADO } from "../../config/estado.ts";
import { getOfficeLabel } from "../candidate.ts";
import { PEARSON_MIN_N } from "../candidateStats/index.ts";
import { formatInteger } from "../electorate.ts";
import type { ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import type { ReportBlock, ReportSection, ReportSource, ReportTable } from "../reportModel/index.ts";
import { CONVENCOES, fontesUnicas, inteiro } from "./apoio.ts";

export function tabelaCatalogoIndicadores(reportDataset: ReportDataset): ReportTable {
  return {
    id: "metodologia-indicadores",
    title: "Indicadores do catálogo e a situação de cada um",
    subtitle:
      "Todo indicador do catálogo aparece, tenha ou não dado neste recorte. Nenhum some em silêncio.",
    columns: [
      { header: "Indicador", format: "texto" },
      { header: "Fonte", format: "texto" },
      { header: "Ano", format: "numero" },
      { header: "Municípios com valor", format: "inteiro" },
      { header: "Situação", format: "texto" },
    ],
    rows: reportDataset.indicadores.map((item) => [
      item.indicator.metric.label,
      item.indicator.metric.sourceLabel,
      item.indicator.metric.referenceYear,
      item.cobertura,
      item.disponivel
        ? "analisado"
        : (item.motivoIndisponibilidade ?? "sem dado suficiente"),
    ]),
    notes: [
      `Um indicador entra na análise com pelo menos ${PEARSON_MIN_N} municípios com valor; abaixo disso o coeficiente vira ruído de amostra pequena.`,
    ],
    source: {
      label: "Catálogo de indicadores da plataforma",
      detail: "Metadados de fonte, ano e método de cada indicador",
    },
  };
}

type EntradaDaMetodologia = {
  contest: CandidateContest;
  reportDataset: ReportDataset;
  analysis: ReportAnalysis;
  fonteEleitoral: ReportSource;
};

function camposDoRecorte({ contest, reportDataset, analysis }: EntradaDaMetodologia): ReportBlock {
  return {
    kind: "campos",
    colunas: 2,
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
        label: "Mínimo para analisar um indicador",
        value: `${formatInteger(reportDataset.minimoMunicipios)} municípios com valor`,
      },
      {
        label: "Indicadores analisados",
        value: `${formatInteger(analysis.indicadores.length)} de ${formatInteger(reportDataset.indicadores.length)} do catálogo`,
      },
    ],
  };
}

function blocosDosMetodos(analysis: ReportAnalysis): ReportBlock[] {
  const intervalo =
    analysis.indicadores.find((item) => item.correlacao.spearmanIntervalo)
      ?.correlacao.spearmanIntervalo ?? null;
  return [
    { kind: "subtitulo", text: "Tratamento de dados ausentes" },
    {
      kind: "lista",
      items: [
        "Município sem total de votos válidos apurado fica fora de toda correlação, comparação de grupos e quadrante — e continua contado no total de votos e na curva de concentração.",
        "Município sem valor de um indicador fica fora daquele cruzamento e é contado na legenda de sem-dado do gráfico.",
        "Indicador que dependa de um campo ausente no snapshot não é preenchido com zero: fica declarado como não analisado, com o motivo.",
        analysis.notaExclusoes ||
          "Nenhum município do recorte ficou fora da análise por falta de denominador.",
      ],
    },
    { kind: "subtitulo", text: "Método de comparação entre grupos" },
    {
      kind: "paragrafo",
      text:
        analysis.indicadores[0]?.grupos?.criterio ??
        "Sem indicador com dado suficiente neste recorte, nenhuma comparação de grupos foi calculada.",
    },
    { kind: "subtitulo", text: "Método de correlação" },
    {
      kind: "paragrafo",
      text:
        (analysis.indicadores[0]?.classificacao.criterio ??
          "Sem indicador com dado suficiente neste recorte, nenhum coeficiente foi calculado.") +
        (intervalo
          ? ` Intervalos de confiança de ${Math.round(intervalo.nivel * 100)}%: ${intervalo.metodo}`
          : ""),
    },
    { kind: "subtitulo", text: "Municípios atípicos" },
    {
      kind: "paragrafo",
      text:
        analysis.indicadores[0]?.atipicos.criterio ??
        "Sem indicador com dado suficiente neste recorte, nenhum município atípico foi listado.",
    },
    { kind: "subtitulo", text: "Concentração" },
    { kind: "paragrafo", text: analysis.concentracao.criterio },
  ];
}

function blocosDeFontesEOmissoes(input: EntradaDaMetodologia): ReportBlock[] {
  const { reportDataset, analysis } = input;
  const unicos = fontesUnicas(
    input.fonteEleitoral,
    reportDataset.indicadores.map((item) => item.indicator),
  );
  const blocks: ReportBlock[] = [];
  if (unicos.length > 0) {
    blocks.push({ kind: "subtitulo", text: "Fontes, com endereço clicável" });
    blocks.push({ kind: "links", items: unicos });
  }
  if (analysis.omissoes.length > 0) {
    blocks.push({ kind: "subtitulo", text: "Cruzamentos não realizados" });
    blocks.push({
      kind: "lista",
      items: analysis.omissoes.map(
        (omissao) => `${omissao.title}: ${omissao.reason}`,
      ),
    });
  }
  return blocks;
}

export function secaoMetodologia(input: EntradaDaMetodologia): ReportSection {
  const { reportDataset, analysis } = input;
  return {
    id: "metodologia",
    title: "Metodologia e fontes",
    subtitle:
      "Como cada número deste relatório foi obtido, e o que ele não permite afirmar.",
    startsNewPage: true,
    blocks: [
      camposDoRecorte(input),
      ...blocosDosMetodos(analysis),
      { kind: "subtitulo", text: "Limitações" },
      { kind: "lista", items: analysis.ressalvas },
      { kind: "subtitulo", text: "Convenções deste documento" },
      { kind: "lista", items: CONVENCOES },
      ...blocosDeFontesEOmissoes(input),
      { kind: "subtitulo", text: "Indicadores incluídos e declarados" },
      { kind: "tabela", table: tabelaCatalogoIndicadores(reportDataset) },
    ],
  };
}


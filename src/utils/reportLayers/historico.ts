/**
 * Tabela e relatório da camada de histórico eleitoral, com as colunas do pleito de
 * comparação quando há candidatura comparada.
 */
import { ESTADO } from "../../config/estado.ts";
import type { ElectionModel } from "../../types/elections";
import { type ReportColumn, type ReportDocument, type ReportImage, type ReportTable, slugifyReport } from "../reportModel/index.ts";
import { formatInteger, formatPercent } from "../electorate.ts";
import { base } from "./base.ts";

function colunasDoHistorico(model: ElectionModel): ReportColumn[] {
  return [
    { header: "Posição", format: "numero" },
    { header: "Município", format: "texto" },
    { header: "Código IBGE", format: "texto", pdfHidden: true },
    { header: "Código TSE", format: "texto", pdfHidden: true },
    { header: "Votos", format: "inteiro" },
    { header: "Votos válidos do município", format: "inteiro", pdfHidden: true },
    { header: "% dos válidos", format: "percentual", decimals: 2 },
    ...(model.comparisonCandidate
      ? ([
          {
            header: `Votos ${model.comparisonContest.electionYear}`,
            format: "inteiro",
          },
          {
            header: `% dos válidos ${model.comparisonContest.electionYear}`,
            format: "percentual",
            decimals: 2,
          },
          { header: "Diferença (p.p.)", format: "decimal", decimals: 2 },
        ] satisfies ReportColumn[])
      : []),
    { header: "Liderou o município", format: "texto" },
  ];
}

export function buildElectionTable(model: ElectionModel): ReportTable {
  const comparison = model.comparisonCandidate;
  const columns = colunasDoHistorico(model);
  const contestLabel = `${model.contest.electionYear} · ${model.contest.officeName} · ${model.contest.round}º turno`;
  return {
    id: "historico",
    title: `Histórico ${model.contest.electionYear}`,
    subtitle: `${contestLabel} · ${model.candidate.ballotName}${model.candidate.party ? ` (${model.candidate.party})` : ""}`,
    columns,
    rows: model.filteredItems.map((item) => [
      item.rank,
      item.municipality.name,
      item.municipality.ibgeCode,
      item.municipality.tseCode,
      item.votes,
      item.validVotes,
      item.sharePct,
      ...(comparison
        ? [
            item.comparisonVotes,
            item.comparisonSharePct,
            item.sharePct - item.comparisonSharePct,
          ]
        : []),
      item.winner ? "sim" : "não",
    ]),
    notes: [
      "Percentual sobre os votos válidos apurados no município, no mesmo pleito e turno.",
      ...(comparison
        ? [
            `Comparação com ${comparison.ballotName}${comparison.party ? ` (${comparison.party})` : ""} em ${model.comparisonContest.electionYear}: a diferença está em pontos percentuais, não em variação relativa.`,
          ]
        : []),
    ],
    source: {
      label: "TSE · Resultados por município",
      detail: `${contestLabel} · votação nominal`,
      url: "https://dadosabertos.tse.jus.br/dataset/resultados",
    },
  };
}

export function buildElectionReport(input: {
  model: ElectionModel;
  generatedAt: Date;
  images?: ReportImage[];
}): ReportDocument {
  const { model } = input;
  const contestLabel = `${model.contest.electionYear} · ${model.contest.officeName} · ${model.contest.round}º turno`;
  const doc = base({
    filenameBase: `relatorio-historico-${model.contest.electionYear}-${slugifyReport(model.contest.officeName)}-${model.contest.round}t-${slugifyReport(model.candidate.ballotName)}`,
    title: "Histórico eleitoral",
    subtitle: model.candidate.party
      ? `${model.candidate.ballotName} (${model.candidate.party})`
      : model.candidate.ballotName,
    scope: contestLabel,
    generatedAt: input.generatedAt,
    images: input.images,
  });
  return {
    ...doc,
    highlights: [
      {
        label: `Votos ${ESTADO.em}`,
        value: formatInteger(model.stateVotes),
        note: `${formatPercent(model.stateSharePct)} dos válidos do cargo`,
      },
      {
        label: "Municípios em que liderou",
        value: formatInteger(model.municipalitiesWon),
        note: `de ${formatInteger(model.allItems.length)} municípios apurados`,
      },
      {
        label: "Melhor município",
        value: model.bestMunicipality.municipality.name,
        note: `${formatPercent(model.bestMunicipality.sharePct)} dos válidos · ${formatInteger(model.bestMunicipality.votes)} votos`,
      },
      {
        label: "Municípios em foco",
        value: `${formatInteger(model.filteredItems.length)} / ${formatInteger(model.allItems.length)}`,
        note: "faixas selecionadas na tela",
      },
    ],
    tables: [buildElectionTable(model)],
  };
}

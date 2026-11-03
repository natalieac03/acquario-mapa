/**
 * Tabela e relatório da camada de espectro ideológico. Índice ausente (nenhum voto do
 * município caiu em partido com nota) sai vazio, jamais 0: na escala 0–10, 0 significaria
 * "extrema esquerda".
 */
import { ESTADO } from "../../config/estado.ts";
import { type ReportColumn, type ReportDocument, type ReportImage, type ReportTable, highlightValue, slugifyReport } from "../reportModel/index.ts";
import type { SpectrumModel } from "../../types/spectrum";
import { formatDecimal, formatInteger, formatPercent } from "../electorate.ts";
import { getSpectrumContestLabel } from "../spectrum/index.ts";
import { base } from "./base.ts";

function colunasDoEspectro(comparisonContest: SpectrumModel["comparisonContest"]): ReportColumn[] {
  return [
    { header: "Posição", format: "numero" },
    { header: "Município", format: "texto" },
    { header: "Código IBGE", format: "texto", pdfHidden: true },
    { header: "Código TSE", format: "texto", pdfHidden: true },
    { header: "Índice ideológico (0–10)", format: "decimal", decimals: 2 },
    ...(comparisonContest
      ? ([
          {
            header: `Índice ${comparisonContest.electionYear}`,
            format: "decimal",
            decimals: 2,
          },
          {
            header: "Deslocamento (pontos)",
            format: "decimal",
            decimals: 2,
          },
        ] satisfies ReportColumn[])
      : []),
    { header: "Esquerda", format: "percentual", decimals: 1 },
    { header: "Centro", format: "percentual", decimals: 1 },
    { header: "Direita", format: "percentual", decimals: 1 },
    { header: "Votos apurados", format: "inteiro" },
    { header: "Votos com nota", format: "inteiro", pdfHidden: true },
    { header: "Votos sem nota", format: "inteiro", pdfHidden: true },
    { header: "Cobertura", format: "percentual", decimals: 1 },
    { header: "Partido mais votado", format: "texto" },
  ];
}

export function buildSpectrumTable(model: SpectrumModel): ReportTable {
  const comparisonContest =
    model.metricId === "shift" ? model.comparisonContest : null;
  const columns = colunasDoEspectro(comparisonContest);
  return {
    id: "espectro",
    title: `Espectro ${model.contest.electionYear}`,
    subtitle: `${getSpectrumContestLabel(model.contest)} · onda ${model.wave.year} do survey · ${model.metricLabel}`,
    columns,
    rows: model.filteredItems.map((item) => [
      item.rank,
      item.municipality.name,
      item.municipality.ibgeCode,
      item.municipality.tseCode,
      item.index,
      ...(comparisonContest ? [item.comparisonIndex, item.shift] : []),
      item.blockSharePct.left,
      item.blockSharePct.center,
      item.blockSharePct.right,
      item.totalVotes,
      item.scoredVotes,
      item.unscoredVotes,
      item.coveragePct,
      item.leadingPartyCode,
    ]),
    notes: [
      "O índice é a média das notas ideológicas dos partidos votados, ponderada pelos votos de cada partido no município — mede o voto, não a opinião de quem votou.",
      "Índice vazio significa que nenhum voto do município caiu em partido com nota no survey. Na escala 0–10, escrever 0 ali significaria “extrema esquerda”: por isso a célula fica vazia.",
      `Cobertura é a fatia dos votos apurados que caiu em partido com nota. Municípios sem índice no recorte: ${formatInteger(model.missingMunicipalityCount)}.`,
    ],
    source: {
      label: `TSE · votação por município + ${model.wave.institution} · notas ideológicas`,
      detail: `${getSpectrumContestLabel(model.contest)} · onda ${model.wave.year} · ${model.wave.citation}`,
      url: model.wave.url,
    },
  };
}

export function buildSpectrumReport(input: {
  model: SpectrumModel;
  generatedAt: Date;
  images?: ReportImage[];
}): ReportDocument {
  const { model } = input;
  const comparisonContest =
    model.metricId === "shift" ? model.comparisonContest : null;
  const doc = base({
    filenameBase: `relatorio-espectro-${model.contest.electionYear}-${slugifyReport(model.contest.officeName)}-${model.contest.round}t`,
    title: "Espectro ideológico",
    subtitle: model.metricLabel,
    scope: comparisonContest
      ? `${getSpectrumContestLabel(comparisonContest)} → ${getSpectrumContestLabel(model.contest)}`
      : getSpectrumContestLabel(model.contest),
    generatedAt: input.generatedAt,
    images: input.images,
  });
  return {
    ...doc,
    highlights: [
      {
        label: `Índice ${ESTADO.de}`,
        value: highlightValue(model.stateIndex, formatDecimal),
        note: `escala 0–10 · onda ${model.wave.year} do survey`,
      },
      ...(comparisonContest
        ? [
            {
              label: "Deslocamento estadual",
              value: highlightValue(
                model.stateShift,
                (valor) => `${valor > 0 ? "+" : ""}${formatDecimal(valor)}`,
              ),
              note: `pontos da escala 0–10 desde ${comparisonContest.electionYear} · positivo = para a direita`,
            },
          ]
        : []),
      {
        label: "Municípios em foco",
        value: `${formatInteger(model.filteredItems.length)} / ${formatInteger(model.allItems.length)}`,
        note: `${formatInteger(model.missingMunicipalityCount)} sem índice no recorte`,
      },
      {
        label: "Cobertura estadual",
        value: formatPercent(model.stateCoveragePct),
        note: `${formatInteger(model.stateScoredVotes)} de ${formatInteger(model.stateTotalVotes)} votos apurados caíram em partido com nota`,
      },
    ],
    tables: [buildSpectrumTable(model)],
  };
}

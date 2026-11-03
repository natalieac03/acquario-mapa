/**
 * CSV do espectro e nome do arquivo. Com a métrica de deslocamento o CSV leva também o
 * pleito comparado e o deslocamento; índice ausente em um dos lados vira célula vazia.
 */
import type { SpectrumModel } from "../../types/spectrum";
import { createCsv, formatCsvDecimal } from "../csv.ts";

type Item = SpectrumModel["filteredItems"][number];

function linhaDoCsv(
  item: Item,
  model: SpectrumModel,
  comparisonContest: SpectrumModel["comparisonContest"],
) {
  return [
    item.municipality.ibgeCode,
    item.municipality.tseCode,
    item.municipality.name,
    model.contest.electionYear,
    model.contest.officeName,
    model.contest.round,
    model.wave.year,
    item.index === null ? "" : formatCsvDecimal(item.index),
    ...(comparisonContest
      ? [
          comparisonContest.electionYear,
          comparisonContest.officeName,
          comparisonContest.round,
          model.comparisonWave?.year ?? "",
          item.comparisonIndex === null ? "" : formatCsvDecimal(item.comparisonIndex),
          item.shift === null ? "" : formatCsvDecimal(item.shift),
        ]
      : []),
    formatCsvDecimal(item.blockSharePct.left),
    formatCsvDecimal(item.blockSharePct.center),
    formatCsvDecimal(item.blockSharePct.right),
    item.totalVotes,
    item.scoredVotes,
    item.unscoredVotes,
    formatCsvDecimal(item.coveragePct),
    item.leadingPartyCode,
    item.rank,
  ];
}

function cabecalhoDoCsv(withShift: boolean) {
  return [
    "codigo_ibge",
    "codigo_tse",
    "municipio",
    "ano",
    "cargo",
    "turno",
    "onda_survey",
    "indice_ideologico",
    ...(withShift
      ? [
          "ano_comparacao",
          "cargo_comparacao",
          "turno_comparacao",
          "onda_survey_comparacao",
          "indice_comparacao",
          "deslocamento_pontos",
        ]
      : []),
    "esquerda_pct",
    "centro_pct",
    "direita_pct",
    "votos_totais",
    "votos_com_nota",
    "votos_sem_nota",
    "cobertura_pct",
    "partido_mais_votado",
    "posicao",
  ];
}

export function createSpectrumCsv(model: SpectrumModel) {
  const comparisonContest =
    model.metricId === "shift" ? model.comparisonContest : null;
  const rows = model.filteredItems.map((item) => linhaDoCsv(item, model, comparisonContest));
  return createCsv(cabecalhoDoCsv(comparisonContest !== null), rows);
}

export function getSpectrumCsvFilename(model: SpectrumModel) {
  return `espectro-${model.contest.electionYear}-${model.contest.officeName.toLowerCase()}-${model.contest.round}t.csv`;
}

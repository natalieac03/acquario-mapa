/**
 * Relatório de crescimento do grupo (visão "Geral" da janela Estatísticas): uma linha por
 * recorte e pleito, com a variação desde o pleito anterior. Célula VAZIA quando não houve
 * apuração para o recorte naquele pleito: 0 viraria "deu zero voto" e a planilha somaria
 * isso sem avisar.
 */
import type { CandidateDataset, GrowthGroupId, GrowthModel } from "../../types/candidate/index.ts";
import { formatDecimal, formatInteger } from "../electorate.ts";
import type { ReportColumn, ReportDocument, ReportHighlight, ReportImage, ReportTable } from "../reportModel/index.ts";
import { baseDocument, fonteTse } from "./base.ts";

const COLUNAS_CRESCIMENTO: ReportColumn[] = [
  { header: "Recorte", format: "texto" },
  { header: "Ano", format: "numero" },
  { header: "Cargo", format: "texto" },
  { header: "Turno", format: "numero" },
  { header: "Votos", format: "inteiro" },
  {
    header: "Variação % desde o pleito anterior",
    format: "percentual",
    decimals: 1,
  },
  { header: "Comparável", format: "texto" },
];

export function buildGrowthTable(
  model: GrowthModel,
  dataset: CandidateDataset,
): ReportTable {
  const rows = [];
  for (const serie of model.series) {
    const setaPorDestino = new Map(
      serie.arrows.map((seta) => [seta.paraContestId, seta]),
    );
    for (const ponto of serie.points) {
      const seta = setaPorDestino.get(ponto.contestId);
      rows.push([
        serie.label,
        ponto.electionYear,
        ponto.officeName,
        ponto.round,
        ponto.votos,
        seta?.variacaoPct ?? null,
        seta?.variacaoPct != null
          ? seta.comparavel
            ? "sim"
            : "cargos diferentes"
          : null,
      ]);
    }
  }
  return {
    id: "crescimento",
    title: "Crescimento",
    subtitle: `${model.breakdownLabel} · ${model.series.length} séries comparadas`,
    columns: COLUNAS_CRESCIMENTO,
    rows,
    notes: [
      "Célula de votos vazia significa recorte sem apuração naquele pleito — não é zero voto.",
      "A coluna Cargo reproduz o nome como o TSE publica (masculino genérico), para o número continuar rastreável até a fonte.",
      model.temCargosDiferentes
        ? "As séries deste grupo atravessam cargos diferentes: a variação marcada como “cargos diferentes” compara disputas de natureza distinta e não mede a mesma corrida duas vezes."
        : "Todos os pleitos deste grupo são do mesmo cargo e turno.",
    ],
    source: fonteTse(
      dataset,
      `Votação nominal por ${model.breakdownLabel.toLowerCase()} · ${dataset.metadata.anos.join(", ")}`,
    ),
  };
}

function highlightsCrescimento(model: GrowthModel): ReportHighlight[] {
  const total = model.series[0];
  const comVoto = total.points.filter((ponto) => ponto.votos !== null);
  return [
    {
      label: "Variação total da série principal",
      value:
        total.variacaoTotalPct === null
          ? "—"
          : `${total.variacaoTotalPct > 0 ? "+" : ""}${formatDecimal(total.variacaoTotalPct)}%`,
      note: total.variacaoTotalComparavel
        ? `${total.label}, do primeiro ao último pleito com voto (mesmo cargo e turno)`
        : `${total.label}, do primeiro ao último pleito com voto — pontas de cargos ou turnos diferentes`,
    },
    {
      label: "Pleitos comparados",
      value: formatInteger(model.pleitos.length),
      note: `${formatInteger(comVoto.length)} com voto apurado na série principal`,
    },
    {
      label: "Recortes na comparação",
      value: formatInteger(Math.max(0, model.series.length - 1)),
      note: `${model.breakdownLabel.toLowerCase()} escolhidos na tela, além da série principal`,
    },
  ];
}

export function buildGrowthReport(input: {
  dataset: CandidateDataset;
  grupo: GrowthGroupId;
  model: GrowthModel;
  generatedAt: Date;
  images?: ReportImage[];
}): ReportDocument {
  const { dataset, model } = input;
  const sufixo =
    input.grupo === "municipais" ? "municipais" : "federais-estaduais";
  const escopoLegivel =
    input.grupo === "municipais"
      ? "Eleições municipais"
      : "Eleições federais e estaduais";
  const doc = baseDocument(dataset, {
    filenameBase: `relatorio-crescimento-${dataset.metadata.slug}-${sufixo}`,
    title: "Crescimento entre eleições",
    subtitle: escopoLegivel,
    scope: `${escopoLegivel} · ${model.breakdownLabel}`,
    generatedAt: input.generatedAt,
    images: input.images,
  });
  return {
    ...doc,
    highlights: highlightsCrescimento(model),
    tables: [buildGrowthTable(model, dataset)],
  };
}

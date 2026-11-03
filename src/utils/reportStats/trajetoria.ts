/**
 * Relatório da visão geral da janela Estatísticas: a trajetória da carreira, um pleito por
 * linha. Cartões no feminino; a coluna "Cargo" mantém o nome cru do TSE (masculino
 * genérico), para o número continuar rastreável até a fonte.
 */
import type { CandidateDataset, TrajectoryPoint } from "../../types/candidate/index.ts";
import type { CareerOverview } from "../../types/candidate/index.ts";
import { getOfficeLabel, isCandidatePendente } from "../candidate.ts";
import { formatDecimal, formatInteger } from "../electorate.ts";
import type { ReportColumn, ReportDocument, ReportHighlight, ReportImage, ReportTable } from "../reportModel/index.ts";
import { baseDocument, fonteTse, omissaoDatasetPendente } from "./base.ts";

const COLUNAS_TRAJETORIA: ReportColumn[] = [
  { header: "Ano", format: "numero" },
  { header: "Cargo", format: "texto" },
  { header: "Turno", format: "numero" },
  { header: "Partido", format: "texto" },
  { header: "Resultado", format: "texto" },
  { header: "Votos no estado", format: "inteiro" },
  { header: "Municípios com voto", format: "inteiro" },
];

export function buildTrajectoryTable(dataset: CandidateDataset): ReportTable {
  const ordenados = [...dataset.contests].sort(
    (a, b) => a.electionYear - b.electionYear || a.round - b.round,
  );
  return {
    id: "trajetoria",
    title: "Trajetória",
    subtitle:
      "Uma linha por eleição disputada, da mais antiga para a mais recente.",
    columns: COLUNAS_TRAJETORIA,
    rows: ordenados.map((contest) => [
      contest.electionYear,
      contest.officeName,
      contest.round,
      contest.candidatura.partido,
      contest.candidatura.resultado,
      contest.votosNoEstado,
      contest.municipiosComVoto,
    ]),
    notes: [
      "Não existe linha de total: cada eleição é um universo próprio de eleitores, cargo e regras, e somar votos de pleitos diferentes produziria um número que não existe.",
      "Pleitos municipais (prefeita, vereadora) são disputados dentro de uma cidade; os demais, no estado inteiro.",
      "A coluna Cargo reproduz o nome como o TSE publica (masculino genérico), para o número continuar rastreável até a fonte.",
    ],
    source: fonteTse(
      dataset,
      `Votação nominal por município · ${dataset.metadata.anos.join(", ")}`,
    ),
  };
}

function highlightsCarreira(
  overview: CareerOverview,
  trajectory: TrajectoryPoint[],
): ReportHighlight[] {
  const { best, growth } = overview;
  const melhorPleito = trajectory.find((ponto) => ponto.id === best?.contestId);
  return [
    {
      label: "Melhor votação da carreira",
      value: best ? formatInteger(best.votos) : "—",
      note: best
        ? `${best.electionYear} · ${melhorPleito ? getOfficeLabel(melhorPleito) : best.officeName}`
        : "sem pleito apurado",
    },
    {
      label: "Crescimento municipal",
      value: growth
        ? `${growth.variacaoPct > 0 ? "+" : ""}${formatDecimal(growth.variacaoPct)}%`
        : "—",
      note: growth
        ? `${getOfficeLabel(growth)}, de ${growth.anoAnterior} para ${growth.anoRecente} (mesmo cargo e turno)`
        : "sem dois pleitos municipais comparáveis (mesmo cargo e turno)",
    },
    {
      label: "Municípios alcançados",
      value: formatInteger(overview.municipiosAlcancados),
      note: "com voto nominal em pelo menos um pleito",
    },
    {
      label: "Campanhas disputadas",
      value: formatInteger(overview.campanhas),
      note: `1º e 2º turno contam como a mesma campanha · ${formatInteger(trajectory.length)} pleitos apurados`,
    },
  ];
}

export function buildTrajectoryReport(input: {
  dataset: CandidateDataset;
  overview: CareerOverview;
  trajectory: TrajectoryPoint[];
  generatedAt: Date;
  images?: ReportImage[];
}): ReportDocument {
  const { dataset } = input;
  const doc = baseDocument(dataset, {
    filenameBase: `relatorio-trajetoria-${dataset.metadata.slug}`,
    title: "Trajetória eleitoral",
    subtitle: "Visão geral da carreira, eleição a eleição",
    scope: "Todas as campanhas disputadas",
    generatedAt: input.generatedAt,
    images: input.images,
  });
  if (isCandidatePendente(dataset)) {
    return { ...doc, omitted: [omissaoDatasetPendente()] };
  }
  return {
    ...doc,
    highlights: highlightsCarreira(input.overview, input.trajectory),
    tables: [buildTrajectoryTable(dataset)],
  };
}


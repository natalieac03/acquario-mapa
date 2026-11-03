/**
 * Peças comuns dos relatórios da janela Estatísticas: candidatura em foco (lida do pleito
 * mais recente do próprio arquivo), procedência e documento base.
 * A fonte (`source`/`sourceUrl`) vem do JSON gravado pelo ETL, então muda no relatório sem
 * edição manual. Dataset ainda não gerado: o relatório sai com a omissão declarada, nunca
 * com abas vazias; é a segunda linha de defesa, os componentes já desabilitam o botão.
 */
import type { CandidateDataset } from "../../types/candidate/index.ts";
import { ESTADO } from "../../config/estado.ts";
import { createReportDocument, type ReportDocument, type ReportImage, type ReportOmission, type ReportSource } from "../reportModel/index.ts";

const ATRIBUICAO =
  "Elaborado com dados públicos do TSE e do IBGE · Plataforma de inteligência eleitoral";

function getCandidatura(dataset: CandidateDataset) {
  const recente = [...dataset.contests].sort(
    (a, b) => b.electionYear - a.electionYear || b.round - a.round,
  )[0];
  if (!recente) return "Candidatura";
  return `${recente.candidatura.nomeUrna} · ${recente.candidatura.partido}`;
}

export function fonteTse(dataset: CandidateDataset, detail: string): ReportSource {
  return {
    label: dataset.metadata.source ?? "TSE · Dados abertos de resultados",
    detail,
    url: dataset.metadata.sourceUrl,
  };
}

export function baseDocument(
  dataset: CandidateDataset,
  input: {
    filenameBase: string;
    title: string;
    subtitle: string;
    scope: string;
    generatedAt: Date;
    images?: ReportImage[];
  },
): ReportDocument {
  return createReportDocument({
    filenameBase: input.filenameBase,
    title: input.title,
    subtitle: input.subtitle,
    scope: input.scope,
    candidatura: getCandidatura(dataset),
    estado: ESTADO.nome,
    generatedAt: input.generatedAt,
    attribution: ATRIBUICAO,
    images: input.images ?? [],
  });
}

export function omissaoDatasetPendente(): ReportOmission {
  return {
    title: "Trajetória da candidata (TSE)",
    reason:
      "Os dados desta instalação ainda não foram baixados do TSE. Rode `bash gerar_dados.sh` na raiz do projeto.",
  };
}


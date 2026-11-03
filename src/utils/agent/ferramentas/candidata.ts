/**
 * Peças comuns aos recortes de `votacao_da_candidata`: a consulta já resolvida,
 * nome de urna (usado nas mensagens em vez do slug) e fonte.
 *
 * - Toda resposta declara recorte temporal, inclusive a de ausência: sem pleito
 *   escolhido, o recorte é a trajetória até o pleito mais recente.
 * - Ausência é envelope próprio: 0 linhas e motivo dito por extenso, nunca zero
 *   fingido. Pleito não encontrado lista por extenso os pleitos da trajetória.
 */
import type {
  FonteFerramenta,
  OrdemFerramenta,
  RespostaFerramenta,
} from "../../../types/agent";
import type { CandidateContest, CandidateDataset } from "../../../types/candidate/index.ts";
import type { MunicipalityProfile } from "../../../types/electorate";
import { getContestLabel } from "../../candidate.ts";
import { pleitosDaCandidataOrdenados } from "../resolvers.ts";

export type RecorteDaCandidata = "municipios" | "bairros" | "trajetoria";

export type ConsultaDaCandidata = {
  dataset: CandidateDataset;
  candidata: string;
  recorte: RecorteDaCandidata;
  ordem: OrdemFerramenta;
  limite: number;
  avisos: string[];
  porId: Map<string, CandidateContest>;
  municipio: MunicipalityProfile | null;
  pleitoPedido: unknown;
};

export function nomeDaCandidata(dataset: CandidateDataset) {
  return (
    dataset.contests[0]?.candidatura.nomeUrna ||
    dataset.metadata.nomeConsultado ||
    dataset.metadata.slug
  );
}

export function fonteDaCandidata(
  dataset: CandidateDataset,
  contest: CandidateContest | null,
  ano?: number,
): FonteFerramenta {
  const maisRecente = pleitosDaCandidataOrdenados(dataset.contests)[0];
  return {
    descricao: `${dataset.metadata.source ?? "TSE — votação nominal por seção"} — votação de ${nomeDaCandidata(dataset)}`,
    ano: contest?.electionYear ?? ano ?? maisRecente?.electionYear,
    pleito: contest ? getContestLabel(contest) : undefined,
    url: dataset.metadata.sourceUrl,
  };
}

export function semVotacao(
  fonte: FonteFerramenta,
  avisos: string[],
  motivo: string,
  resumo: Record<string, unknown>,
): RespostaFerramenta {
  return {
    ok: true,
    tipo: "votacao_da_candidata",
    total: 0,
    dados: [],
    fonte,
    avisos: [...avisos, motivo],
    resumo: { ...resumo, temVotoApurado: false },
  };
}

export function motivoPleitoNaoEncontrado(consulta: ConsultaDaCandidata, termo: string) {
  return `Pleito não encontrado na trajetória de ${consulta.candidata}: "${termo}". Disponíveis: ${pleitosDaCandidataOrdenados(consulta.dataset.contests).map(getContestLabel).join("; ")}.`;
}

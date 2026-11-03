/**
 * Medição de uma unidade da camada: métrica, votos por local e escopo da candidata.
 *
 * - Só entram votos válidos (finitos e positivos) por sigla.
 * - A métrica sai da ESCOLHA guardada no estado, não do cargo do pleito.
 * - O pleito dela exige trajetória gerada e cadastro de locais; id guardado que
 *   não vale mais cede lugar ao pleito dela mais recente, nunca a um mapa vazio.
 * - Os votos dela são reindexados pela convenção do CADASTRO antes de qualquer
 *   cruzamento (`canonicalPlaceId`). Fora do escopo da disputa é ausência (null);
 *   dentro, falta de registro é zero medido (`getPollingCandidateScope`).
 * - Valor da métrica ativa: índice, percentual da sigla ou voto dela (absoluto ou
 *   por mil eleitores). Votos por sigla do pleito somam o pleito inteiro, não o
 *   recorte.
 */
import type { CandidateContest, CandidateDataset } from "../../types/candidate/index.ts";
import type { PollingPlace, PollingState } from "../../types/pollingPlaces";
import { votosPorMilEleitores } from "../candidate.ts";
import type { PartySpectrumIndex } from "../spectrum/index.ts";
import {
  canonicalPlaceId,
  getPollingCandidateScope,
  listPollingCandidateContests,
  reindexarLocaisDaCandidata,
} from "./candidata.ts";
import { getPollingMetric } from "./configuracao.ts";
import { addVotesToTally, createTally, finishTally } from "./contagem.ts";

export type Medidas = ReturnType<typeof finishTally>;
export type MetricaDosLocais = ReturnType<typeof getPollingMetric>;

export type Medicao = {
  index: PartySpectrumIndex;
  waveYear: number;
  metric: MetricaDosLocais;
  partyCode: string;
  candidateRate: boolean;
  votesByPlace: Record<string, Record<string, number>>;
  candidateContest: CandidateContest | null;
  candidateScope: Set<string> | null;
  candidateByPlace: Record<string, number>;
};

export function somarVotosPorSigla(destino: Record<string, number>, votos: Record<string, number>) {
  for (const [party, amount] of Object.entries(votos)) {
    if (!Number.isFinite(amount) || amount <= 0) continue;
    destino[party] = (destino[party] ?? 0) + amount;
  }
}

export function medirVotos(medicao: Medicao, porSigla: Record<string, number>): Medidas {
  const tally = createTally();
  addVotesToTally(tally, porSigla, medicao);
  return finishTally(tally, medicao.partyCode);
}

export function resolverPleitoDaCandidata(
  candidate: CandidateDataset | null,
  state: PollingState,
): CandidateContest | null {
  if (!state.candidateContestId) return null;
  const candidateOptions = listPollingCandidateContests(candidate);
  return (
    candidate?.contests.find(
      (item) =>
        item.id === state.candidateContestId &&
        candidateOptions.some((option) => option.id === item.id),
    ) ??
    candidate?.contests.find((item) => item.id === candidateOptions[0]?.id) ??
    null
  );
}

export function votosDaCandidataNoLocal(medicao: Medicao, placeId: string, ibgeCode: string) {
  if (!medicao.candidateContest) return null;
  if (medicao.candidateScope && !medicao.candidateScope.has(ibgeCode)) return null;
  return medicao.candidateByPlace[canonicalPlaceId(placeId)] ?? 0;
}

export function votosPorMilOuNulo(votos: number | null, eleitorado: number) {
  return votos === null ? null : votosPorMilEleitores(votos, eleitorado);
}

export function valorDaMetrica(
  medicao: Medicao,
  medidas: Medidas,
  candidata: { votos: number | null; eleitorado: number },
): number | null {
  if (medicao.metric === "indice") return medidas.index;
  if (medicao.metric === "votoPartido") return medidas.partySharePct;
  if (candidata.votos === null) return null;
  return medicao.candidateRate
    ? votosPorMilEleitores(candidata.votos, candidata.eleitorado)
    : candidata.votos;
}

export function prepararMedicao(entrada: {
  index: PartySpectrumIndex;
  waveYear: number;
  state: PollingState;
  candidateContest: CandidateContest | null;
  votes: Record<string, Record<string, number>> | null;
}): Omit<Medicao, "partyCode"> {
  const { state, candidateContest } = entrada;
  const metric = getPollingMetric(state.partyCode, candidateContest ? candidateContest.id : null);
  return {
    index: entrada.index,
    waveYear: entrada.waveYear,
    metric,
    candidateRate: metric === "votosCandidata" && state.candidateRate,
    votesByPlace: entrada.votes ?? {},
    candidateContest,
    candidateScope: candidateContest ? getPollingCandidateScope(candidateContest) : null,
    candidateByPlace: reindexarLocaisDaCandidata(candidateContest?.locais),
  };
}

export function votosDoPleitoPorSigla(places: readonly PollingPlace[], votesByPlace: Medicao["votesByPlace"]) {
  const porSigla: Record<string, number> = {};
  for (const place of places) somarVotosPorSigla(porSigla, votesByPlace[place.id] ?? {});
  const total = Object.values(porSigla).reduce((soma, votos) => soma + votos, 0);
  return { porSigla, total };
}

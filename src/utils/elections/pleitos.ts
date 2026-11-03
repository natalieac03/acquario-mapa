/**
 * Pleitos, candidaturas e comparação no histórico eleitoral.
 * - O próprio pleito nunca é alvo de comparação; sem alternativa real a comparação é
 *   declarada indisponível (null), jamais auto-comparação com evolução zero.
 * - Candidatura equivalente casa por nome completo, nome de urna ou partido, nunca por
 *   posição na lista; sem equivalente, a comparação fica indisponível.
 * - isElectionDatasetPendente: true enquanto o histórico do TSE for o placeholder do
 *   repositório (sem pleito ou marcado "pendente"); nada inventa pleito, candidatura
 *   ou voto para preencher a ausência.
 */
import type { ElectionCandidate, ElectionContest, ElectionDataset, ElectionMetricId } from "../../types/elections";

export const ELECTION_METRICS: Array<{
  id: ElectionMetricId;
  label: string;
  description: string;
}> = [
  {
    id: "share",
    label: "Participação nos votos válidos",
    description: "Percentual do candidato entre os votos válidos do município.",
  },
  {
    id: "votes",
    label: "Quantidade de votos",
    description: "Total nominal recebido pelo candidato em cada município.",
  },
  {
    id: "swing",
    label: "Diferença entre duas séries",
    description: "Variação da participação municipal em pontos percentuais.",
  },
];

export function getContest(dataset: ElectionDataset, contestId: string) {
  return dataset.contests.find((contest) => contest.id === contestId);
}

export function getCandidate(contest: ElectionContest, candidateId: string) {
  return contest.candidates.find((candidate) => candidate.id === candidateId);
}

export function getComparableContests(
  dataset: ElectionDataset,
  contest: ElectionContest,
) {
  return dataset.contests.filter(
    (candidate) =>
      candidate.id !== contest.id &&
      candidate.officeCode === contest.officeCode &&
      candidate.round === contest.round,
  );
}

function isSelfComparison(
  candidate: { id: string },
  contest: { candidates: Array<{ id: string }> },
) {
  return contest.candidates.some((item) => item.id === candidate.id);
}

export function findComparableCandidate(
  source: ElectionCandidate,
  target: ElectionContest,
): ElectionCandidate | null {
  if (isSelfComparison(source, target)) return null;
  const normalizedFullName = source.fullName.toLocaleLowerCase("pt-BR");
  const normalizedBallotName = source.ballotName.toLocaleLowerCase("pt-BR");
  return (
    target.candidates.find(
      (candidate) =>
        candidate.fullName.toLocaleLowerCase("pt-BR") === normalizedFullName,
    ) ??
    target.candidates.find(
      (candidate) =>
        candidate.ballotName.toLocaleLowerCase("pt-BR") === normalizedBallotName,
    ) ??
    target.candidates.find(
      (candidate) => candidate.party && candidate.party === source.party,
    ) ??
    null
  );
}

export function isElectionDatasetPendente(dataset: ElectionDataset): boolean {
  return dataset.metadata.status === "pendente" || dataset.contests.length === 0;
}

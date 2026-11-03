/**
 * Pleitos do espectro a partir de duas fontes: o snapshot de candidaturas (somando os
 * votos de todas as candidaturas de um mesmo partido) e o snapshot de votos por partido
 * (eleições municipais).
 */
import type { ElectionDataset } from "../../types/elections";
import type { PartySpectrumRegistry, SpectrumSourceContest } from "../../types/spectrum";
import { resolveWaveYear } from "./indice.ts";

export function buildContestsFromElections(
  elections: ElectionDataset,
  registry: PartySpectrumRegistry,
): SpectrumSourceContest[] {
  return elections.contests.map((contest) => {
    const partyByCandidate = new Map(
      contest.candidates.map((candidate) => [candidate.id, candidate.party]),
    );
    const municipalities: Record<string, Record<string, number>> = {};
    for (const [ibgeCode, result] of Object.entries(contest.municipalities)) {
      const byParty: Record<string, number> = {};
      for (const [candidateId, votes] of Object.entries(result.votes)) {
        const party = partyByCandidate.get(candidateId);
        if (!party || !votes) continue;
        byParty[party] = (byParty[party] ?? 0) + votes;
      }
      municipalities[ibgeCode] = byParty;
    }
    return {
      id: `elections:${contest.id}`,
      electionYear: contest.electionYear,
      round: contest.round,
      officeCode: contest.officeCode,
      officeName: contest.officeName,
      origin: "candidates" as const,
      waveYear: resolveWaveYear(registry, contest.electionYear),
      stateTotalVotes: contest.stateValidVotes,
      municipalities,
    };
  });
}

export type PartyVotesDataset = {
  metadata: { schemaVersion: number; municipalityCount: number };
  contests: Array<{
    id: string;
    electionYear: number;
    round: number;
    officeCode: number;
    officeName: string;
    stateTotalVotes: number;
    municipalities: Record<string, { totalVotes: number; votes: Record<string, number> }>;
  }>;
};

export function buildContestsFromPartyVotes(
  dataset: PartyVotesDataset | null | undefined,
  registry: PartySpectrumRegistry,
): SpectrumSourceContest[] {
  if (!dataset || !Array.isArray(dataset.contests)) return [];
  return dataset.contests.map((contest) => {
    const municipalities: Record<string, Record<string, number>> = {};
    for (const [ibgeCode, result] of Object.entries(contest.municipalities)) {
      municipalities[ibgeCode] = { ...result.votes };
    }
    return {
      id: `parties:${contest.id}`,
      electionYear: contest.electionYear,
      round: contest.round,
      officeCode: contest.officeCode,
      officeName: contest.officeName,
      origin: "parties" as const,
      waveYear: resolveWaveYear(registry, contest.electionYear),
      stateTotalVotes: contest.stateTotalVotes,
      municipalities,
    };
  });
}

export function buildSpectrumContests(
  elections: ElectionDataset,
  partyVotes: PartyVotesDataset | null | undefined,
  registry: PartySpectrumRegistry,
): SpectrumSourceContest[] {
  return [
    ...buildContestsFromPartyVotes(partyVotes, registry),
    ...buildContestsFromElections(elections, registry),
  ].sort(
    (a, b) =>
      b.electionYear - a.electionYear ||
      a.officeCode - b.officeCode ||
      a.round - b.round,
  );
}

export function getSpectrumContestLabel(contest: SpectrumSourceContest) {
  return `${contest.electionYear} · ${contest.officeName} · ${contest.round}º turno`;
}

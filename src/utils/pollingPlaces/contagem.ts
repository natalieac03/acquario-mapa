/**
 * Acumuladores de voto da camada de locais.
 *
 * - Soma votos por sigla com as primitivas do espectro (nota do partido na onda do
 *   pleito); a sigla em foco é somada à parte, sem interferir no índice.
 * - Percentual só existe com denominador: sem voto apurado na unidade (ou sem sigla
 *   escolhida) é ausente, jamais 0%; com apuração e sem voto da sigla, 0 é zero de
 *   verdade e a unidade segue no ranking.
 * - Grafia de exibição do bairro: a mais frequente entre os locais; no empate, a do
 *   local com mais eleitores (determinístico, o rótulo não oscila).
 * - A medida da candidata tem lista de pleitos própria: os dela quase não coincidem
 *   com os de `votes-*.json`, e misturar mostraria "sem dado" em pleito que ela nem
 *   disputou.
 */
import type { SpectrumBlock } from "../../types/spectrum";
import { resolvePartyScore, type PartySpectrumIndex } from "../spectrum/index.ts";

type Tally = {
  totalVotes: number;
  scoredVotes: number;
  weightedSum: number;
  blockVotes: Record<SpectrumBlock, number>;
  leadingPartyCode: string;
  leadingPartyVotes: number;
  partyVotes: number;
};

export function createTally(): Tally {
  return {
    totalVotes: 0,
    scoredVotes: 0,
    weightedSum: 0,
    blockVotes: { left: 0, center: 0, right: 0 },
    leadingPartyCode: "",
    leadingPartyVotes: 0,
    partyVotes: 0,
  };
}

export function addVotesToTally(
  tally: Tally,
  byParty: Record<string, number>,
  { index, waveYear, partyCode = "" }: { index: PartySpectrumIndex; waveYear: number; partyCode?: string },
) {
  for (const [party, votes] of Object.entries(byParty)) {
    if (!Number.isFinite(votes) || votes <= 0) continue;
    tally.totalVotes += votes;
    if (party === partyCode) tally.partyVotes += votes;
    if (
      votes > tally.leadingPartyVotes ||
      (votes === tally.leadingPartyVotes &&
        party.localeCompare(tally.leadingPartyCode, "pt-BR") < 0)
    ) {
      tally.leadingPartyVotes = votes;
      tally.leadingPartyCode = party;
    }
    const resolved = resolvePartyScore(index, party, waveYear);
    if (!resolved) continue;
    tally.scoredVotes += votes;
    tally.weightedSum += votes * resolved.score;
    tally.blockVotes[resolved.block] += votes;
  }
}

export function finishTally(tally: Tally, partyCode = "") {
  const index = tally.scoredVotes > 0 ? tally.weightedSum / tally.scoredVotes : null;
  return {
    index,
    totalVotes: tally.totalVotes,
    scoredVotes: tally.scoredVotes,
    unscoredVotes: tally.totalVotes - tally.scoredVotes,
    coveragePct:
      tally.totalVotes > 0 ? (tally.scoredVotes / tally.totalVotes) * 100 : 0,
    partyVotes: tally.partyVotes,
    partySharePct:
      partyCode && tally.totalVotes > 0
        ? (tally.partyVotes / tally.totalVotes) * 100
        : null,
    blockVotes: { ...tally.blockVotes },
    blockSharePct: {
      left: tally.scoredVotes > 0 ? (tally.blockVotes.left / tally.scoredVotes) * 100 : 0,
      center:
        tally.scoredVotes > 0 ? (tally.blockVotes.center / tally.scoredVotes) * 100 : 0,
      right:
        tally.scoredVotes > 0 ? (tally.blockVotes.right / tally.scoredVotes) * 100 : 0,
    },
    leadingPartyCode: tally.leadingPartyCode,
    leadingPartyVotes: tally.leadingPartyVotes,
  };
}

export function mostFrequentSpelling(entries: Array<{ value: string; weight: number }>) {
  const counts = new Map<string, { count: number; weight: number }>();
  for (const entry of entries) {
    const current = counts.get(entry.value) ?? { count: 0, weight: 0 };
    counts.set(entry.value, {
      count: current.count + 1,
      weight: current.weight + entry.weight,
    });
  }
  let best = entries[0]?.value ?? "";
  let bestCount = 0;
  let bestWeight = -1;
  for (const [value, tally] of counts) {
    if (
      tally.count > bestCount ||
      (tally.count === bestCount && tally.weight > bestWeight) ||
      (tally.count === bestCount &&
        tally.weight === bestWeight &&
        value.localeCompare(best, "pt-BR") < 0)
    ) {
      best = value;
      bestCount = tally.count;
      bestWeight = tally.weight;
    }
  }
  return best;
}

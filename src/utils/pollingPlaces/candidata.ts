/**
 * Medida "votos da candidata" na camada de locais: pleitos dela, escopo e ids.
 *
 * - Rótulo do pleito: ano + cargo no feminino (+ turno quando > 1). Só vira mapa o
 *   pleito com recorte por local (`locais: null` = TSE sem cadastro de locais no
 *   ano, fica de fora); ordem do mais recente para o mais antigo.
 * - AUSÊNCIA × ZERO, a regra decisiva: o ETL só acumula voto onde ela teve voto.
 *   Pleito MUNICIPAL (cargos 11 e 13): local na cidade dela sem registro = 0 de
 *   verdade; local de outra cidade = null (fora da disputa, cor de ausente, fora do
 *   ranking). Pleito estadual/federal: local ausente = 0 em qualquer cidade. O
 *   escopo é o conjunto de IBGEs em que ela estava na urna, ou null = estado todo.
 * - Os locais dela são reindexados pela convenção de id do CADASTRO (código TSE do
 *   município com zeros à esquerda, 5 dígitos) antes de qualquer cruzamento; ids
 *   que canonizam para o mesmo local somam, porque perder um seria perder voto.
 */
import type { CandidateContest, CandidateDataset } from "../../types/candidate/index.ts";
import type { PollingCandidateAvailability, PollingCandidateContestOption } from "../../types/pollingPlaces";
import { getOfficeLabel, isCandidatePendente } from "../candidate.ts";
import { isMunicipalContest } from "../candidateStats/index.ts";

export function getPollingCandidateContestLabel(contest: CandidateContest) {
  return `${contest.electionYear} · ${getOfficeLabel(contest)}`;
}

export function listPollingCandidateContests(
  dataset: CandidateDataset | null | undefined,
): PollingCandidateContestOption[] {
  if (!dataset || isCandidatePendente(dataset)) return [];
  return dataset.contests
    .filter((contest) => Object.keys(contest.locais ?? {}).length > 0)
    .slice()
    .sort(
      (a, b) =>
        b.electionYear - a.electionYear ||
        a.round - b.round ||
        a.officeCode - b.officeCode,
    )
    .map((contest) => ({
      id: contest.id,
      label: getPollingCandidateContestLabel(contest),
      electionYear: contest.electionYear,
      officeCode: contest.officeCode,
      officeName: contest.officeName,
      round: contest.round,
      municipal: isMunicipalContest(contest),
      placeCount: Object.keys(contest.locais ?? {}).length,
      votes: contest.votosNoEstado,
    }));
}

export function getPollingCandidateAvailability(
  dataset: CandidateDataset | null | undefined,
): PollingCandidateAvailability {
  if (!dataset || isCandidatePendente(dataset)) return "pendente";
  return listPollingCandidateContests(dataset).length > 0
    ? "disponivel"
    : "sem-recorte";
}

export function getPollingCandidateScope(
  contest: CandidateContest,
): Set<string> | null {
  if (!isMunicipalContest(contest)) return null;
  return new Set(Object.keys(contest.municipios));
}

export function canonicalPlaceId(id: string): string {
  const partes = id.split("-");
  if (partes.length !== 3) return id;
  const [municipio, zona, local] = partes;
  if (!/^\d+$/.test(municipio)) return id;
  return `${municipio.padStart(5, "0")}-${zona}-${local}`;
}

export function reindexarLocaisDaCandidata(
  locais: Record<string, number> | null | undefined,
): Record<string, number> {
  if (!locais) return {};
  const reindexado: Record<string, number> = {};
  for (const [id, votos] of Object.entries(locais)) {
    const chave = canonicalPlaceId(id);
    reindexado[chave] = (reindexado[chave] ?? 0) + votos;
  }
  return reindexado;
}

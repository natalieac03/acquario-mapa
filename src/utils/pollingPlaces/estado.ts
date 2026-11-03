/**
 * Estado da camada de locais: padrão e saneamento do que vem de fora.
 *
 * - Abre no índice ideológico (sem sigla em foco); a medida da candidata nunca é
 *   padrão, é escolha deliberada.
 * - Valores de fora (armazenamento local, link antigo): o pleito dela só sobrevive
 *   na forma "ano-cargo-turno" e a sigla só se parecer código de partido. O modelo
 *   ainda descarta pleito sem cadastro de locais e sigla sem voto apurado.
 */
import type { AnalysisBand } from "../../types/analysis";
import type { PollingState } from "../../types/pollingPlaces";
import type { SpectrumSourceContest } from "../../types/spectrum";
import { ALL_ANALYSIS_BANDS } from "../analysis/index.ts";

export function getDefaultPollingState(
  contests: SpectrumSourceContest[],
): PollingState {
  return {
    contestId: contests[0]?.id ?? "",
    viewMode: "places",
    municipalityId: null,
    partyCode: null,
    candidateContestId: null,
    candidateRate: false,
    activeBands: [...ALL_ANALYSIS_BANDS],
    sortDirection: "desc",
  };
}

function sanitizeCandidateContestId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return /^\d{4}-\d{1,2}-\d{1,2}$/.test(id) ? id : null;
}

function sanitizePartyCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9ÇÃÁÉÍÓÚÂÊÔ.\- ]{1,24}$/.test(code) ? code : null;
}

export function sanitizePollingState(
  value: unknown,
  contests: SpectrumSourceContest[],
): PollingState {
  const fallback = getDefaultPollingState(contests);
  if (!value || typeof value !== "object") return fallback;
  const raw = value as Record<string, unknown>;
  const contest =
    typeof raw.contestId === "string"
      ? contests.find((item) => item.id === raw.contestId)
      : undefined;
  const activeBands = Array.isArray(raw.activeBands)
    ? Array.from(
        new Set(
          raw.activeBands.filter(
            (band): band is AnalysisBand =>
              typeof band === "number" &&
              Number.isInteger(band) &&
              band >= 0 &&
              band <= 4,
          ),
        ),
      ).sort((a, b) => a - b)
    : [];
  return {
    contestId: contest?.id ?? fallback.contestId,
    viewMode: raw.viewMode === "neighborhoods" ? "neighborhoods" : "places",
    municipalityId:
      typeof raw.municipalityId === "string" && /^\d{7}$/.test(raw.municipalityId)
        ? raw.municipalityId
        : null,
    partyCode: sanitizePartyCode(raw.partyCode),
    candidateContestId: sanitizeCandidateContestId(raw.candidateContestId),
    candidateRate: raw.candidateRate === true,
    activeBands: activeBands.length ? activeBands : [...ALL_ANALYSIS_BANDS],
    sortDirection: raw.sortDirection === "asc" ? "asc" : "desc",
  };
}

export { toggleAnalysisBand as togglePollingBand } from "../analysis/index.ts";

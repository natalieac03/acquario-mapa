/**
 * Resumo de um recorte de municípios e o estado compartilhável por link.
 * - População 16+ e alfabetização vêm do Censo 2022 e só somam os municípios com
 *   dado: penetração eleitoral = Σ eleitorado / Σ população 16+, alfabetização =
 *   Σ alfabetizadas 15+ / Σ população 15+, ambas null sem cobertura.
 * - missingAgeCount e missingLiteracyCount contam os municípios sem esse dado.
 */
import type { AnalysisState } from "./analysis";
import type { MunicipalityProfile } from "./electorate";

export type TerritorialSelectionSummary = {
  municipalityCount: number;
  electorate: number;
  populationEstimate: number;
  population16Plus: number;
  electoralPenetrationPct: number | null;
  share16to24Pct: number | null;
  share60PlusPct: number | null;
  missingAgeCount: number;
  literacyRatePct: number | null;
  missingLiteracyCount: number;
  stateSharePct: number;
  biometricsPct: number;
  disabilityPct: number;
  femalePct: number;
  socialNamePerTenThousand: number;
  largestMunicipality: MunicipalityProfile | null;
};

export type SharedWorkspaceState = {
  analysisState: AnalysisState;
  selectionIds: string[];
};

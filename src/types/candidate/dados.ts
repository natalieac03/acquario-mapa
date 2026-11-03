/**
 * Trajetória de uma candidatura em foco (aba da candidata), espelhando
 * `src/data/candidato/<slug>.json` (`scripts/process_candidato_foco.py`).
 * - `null` = dado inexistente, nunca zero: sem denominador (válidos ou eleitorado)
 *   não há taxa nem rank, e linha sem valor nem entra no ranking. votosDoPartido
 *   é null quando o partido não teve voto apurado ali.
 * - Pleito: id "ano-cargo-turno" (ex.: "2022-6-1"); locais (placeId -> votos) é
 *   null quando o ano não tem cadastro de locais, bairros (ibge -> bairro
 *   normalizado -> votos) null sem recorte submunicipal.
 * - ElectorateIndex (ibge -> eleitorado) é null enquanto o snapshot do eleitorado
 *   for placeholder; métricas com requiresElectorate só existem com ele gerado.
 *   ElectorateSource é o recorte mínimo do electorate.json (estrutural, para testes).
 * - status "pendente" só no placeholder inicial.
 */
export type CandidateMetadata = {
  schemaVersion: number;
  state: string;
  slug: string;
  status?: string;
  nomeConsultado?: string;
  processedAtUtc?: string;
  pleitos: number;
  anos: number[];
  cargos: string[];
  anosSemDado?: string[];
  anosSemCadastroDeLocais?: number[];
  source?: string;
  sourceUrl?: string;
  candidatesUrl?: string;
  privacyLevel?: string;
  note?: string;
};

export type CandidateCandidatura = {
  sqCandidato: string;
  nomeCompleto: string;
  nomeUrna: string;
  partido: string;
  numero: string;
  situacaoCandidatura: string;
  resultado: string;
};

export type CandidateMunicipio = {
  nome: string;
  votos: number;
  validos: number;
  percentualValidos: number | null;
  votosDoPartido: number | null;
  percentualDoPartido: number | null;
  posicaoNoMunicipio: number | null;
  candidaturasComVoto: number;
};

export type CandidateConcentracao = {
  top5: number;
  top10: number;
  top20: number;
};

export type CandidateContest = {
  id: string;
  electionYear: number;
  officeCode: number;
  officeName: string;
  round: number;
  electionDates?: string[];
  candidatura: CandidateCandidatura;
  votosNoEstado: number;
  posicaoNoEstado: number | null;
  candidaturasNoPleito: number;
  municipiosComVoto: number;
  concentracaoPercentual: CandidateConcentracao;
  votosSemLocalDeVotacao: number;
  temRecorteSubmunicipal: boolean;
  municipios: Record<string, CandidateMunicipio>;
  locais: Record<string, number> | null;
  bairros: Record<string, Record<string, number>> | null;
};

export type CandidateDataset = {
  metadata: CandidateMetadata;
  contests: CandidateContest[];
};

export type ElectorateSource = {
  metadata: { status?: string };
  municipalities: Record<string, { electorate: number }>;
};

export type ElectorateIndex = Record<string, number> | null;

export type CandidateRankingMetricId =
  | "votos"
  | "percentualValidos"
  | "percentualPartido"
  | "votosPorMilEleitores";

export type CandidateRankingMetric = {
  id: CandidateRankingMetricId;
  label: string;
  shortLabel: string;
  description: string;
  csvHeader: string;
  requiresElectorate: boolean;
};

export type CandidateRankingRow = {
  ibgeCode: string;
  nome: string;
  votos: number;
  value: number;
  posicaoNoMunicipio: number | null;
  eleitorado: number | null;
};

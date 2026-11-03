/**
 * Validadores dos snapshots de src/data, no padrão de parsePollingPlacesDataset.
 * Três caminhos por arquivo: dado gerado é validado registro a registro contra o
 * tipo do domínio; placeholder (metadata.status "pendente") vira o conjunto vazio
 * do tipo, montado aqui por extenso porque os placeholders não trazem todos os
 * campos; qualquer outra coisa é DadoInvalidoError com o caminho do primeiro
 * campo errado (snapshot quebrado falha na carga, não como NaN numa tabela).
 * - Espectro (editado à mão), base sintética de cadastros (sempre gerada pelo
 *   script) e contrato do agente (shared/agent-tools.json, compartilhado com o
 *   backend) não têm placeholder: só formato certo. O JSON Schema das
 *   ferramentas é recursivo em `properties` e `items`.
 * - O placeholder da trajetória já tem a forma do tipo e passa pela própria guarda.
 * - Cadastros salvos no navegador vêm de fora do app: registro fora do formato
 *   é descartado em vez de quebrar o mapa. Funções puras, testadas no node.
 */
import type { ContratoFerramentas, EsquemaJson } from "../types/agent";
import type { AgeStructureDataset } from "../types/ageStructure";
import type { CandidateDataset } from "../types/candidate/index.ts";
import type { ElectionDataset } from "../types/elections";
import type { ElectorateDataset } from "../types/electorate";
import type { LiteracyDataset } from "../types/literacy";
import type {
  CampaignRegistration,
  CampaignRegistrationDataset,
} from "../types/registrations";
import type { SocioeconomicDataset, SocioeconomicIndicatorId } from "../types/socioeconomic";
import type { PartySpectrumRegistry } from "../types/spectrum";
import type { PartyVotesDataset } from "../utils/spectrum/index.ts";
import {
  DadoInvalidoError,
  booleano,
  chavesFixas,
  ehPendente,
  type Guarda,
  lista,
  literal,
  nulo,
  numero,
  objeto,
  opcional,
  registro,
  texto,
} from "./guardas.ts";

function validar<T>(arquivo: string, bruto: unknown, guarda: Guarda<T>, vazio: (metadados: Record<string, unknown>) => T): T {
  const erros: string[] = [];
  if (guarda(bruto, arquivo, erros)) return bruto;
  if (ehPendente(bruto)) return vazio(bruto.metadata);
  throw new DadoInvalidoError(arquivo, erros);
}

function textoDe(metadados: Record<string, unknown>, chave: string, padrao = ""): string {
  const valor = metadados[chave];
  return typeof valor === "string" ? valor : padrao;
}

function numeroDe(metadados: Record<string, unknown>, chave: string, padrao = 0): number {
  const valor = metadados[chave];
  return typeof valor === "number" && Number.isFinite(valor) ? valor : padrao;
}

const arquivoDeEntrada = objeto({ name: texto, sha256: texto });

const guardaEleitorado = objeto({
  metadata: objeto({
    state: texto,
    status: opcional(texto),
    year: numero,
    source: texto,
    dataset: texto,
    profileGeneratedAt: texto,
    mappingGeneratedAt: texto,
    processedAtUtc: texto,
    processedRows: numero,
    municipalityCount: numero,
    stateElectorate: numero,
    electorateThresholds: lista(numero),
    inputFiles: registro(arquivoDeEntrada),
  }),
  municipalities: registro(
    objeto({
      ibgeCode: texto,
      tseCode: texto,
      name: texto,
      electorate: numero,
      stateSharePct: numero,
      stateRank: numero,
      zoneCount: numero,
      biometrics: numero,
      biometricsPct: numero,
      registeredDisability: numero,
      socialName: numero,
      topAgeGroup: objeto({ label: texto, electorate: numero, percentage: numero }),
      gender: objeto({ female: numero, male: numero, notInformed: numero }),
    }),
  ),
});

export function parseElectorateDataset(bruto: unknown): ElectorateDataset {
  return validar("electorate.json", bruto, guardaEleitorado, (m) => ({
    metadata: {
      state: textoDe(m, "state"),
      status: "pendente",
      year: numeroDe(m, "year"),
      source: textoDe(m, "source"),
      dataset: textoDe(m, "dataset"),
      profileGeneratedAt: textoDe(m, "profileGeneratedAt"),
      mappingGeneratedAt: textoDe(m, "mappingGeneratedAt"),
      processedAtUtc: textoDe(m, "processedAtUtc"),
      processedRows: 0,
      municipalityCount: 0,
      stateElectorate: 0,
      electorateThresholds: [],
      inputFiles: {},
    },
    municipalities: {},
  }));
}

export const INDICADORES_IBGE = [
  "populationEstimate",
  "censusPopulation",
  "populationDensity",
  "gdpPerCapita",
  "schoolAttendance",
  "occupiedPopulation",
  "formalAverageSalary",
  "adequateSanitation",
  "lowIncomePopulation",
] as const satisfies readonly SocioeconomicIndicatorId[];

const guardaSocioeconomico = objeto({
  metadata: objeto({
    state: texto,
    status: opcional(texto),
    municipalityCount: numero,
    source: texto,
    sourceUrl: texto,
    apiVersion: texto,
    retrievedAtUtc: texto,
    indicatorCount: numero,
    indicators: lista(
      objeto({
        code: literal(...INDICADORES_IBGE),
        ibgeIndicatorId: numero,
        label: texto,
        shortLabel: texto,
        description: texto,
        referenceYear: numero,
        unit: texto,
        valueFormat: literal("integer", "decimal", "currency", "percent"),
        requiredCoverage: booleano,
        coverageCount: numero,
        missingMunicipalityCodes: lista(texto),
      }),
    ),
  }),
  municipalities: registro(
    objeto({
      ibgeCode: texto,
      name: texto,
      values: chavesFixas(INDICADORES_IBGE, nulo(numero)),
    }),
  ),
});

export function parseSocioeconomicDataset(bruto: unknown): SocioeconomicDataset {
  return validar("socioeconomic.json", bruto, guardaSocioeconomico, (m) => ({
    metadata: {
      state: textoDe(m, "state"),
      status: "pendente",
      municipalityCount: 0,
      source: textoDe(m, "source"),
      sourceUrl: textoDe(m, "sourceUrl"),
      apiVersion: textoDe(m, "apiVersion"),
      retrievedAtUtc: textoDe(m, "retrievedAtUtc"),
      indicatorCount: 0,
      indicators: [],
    },
    municipalities: {},
  }));
}

const guardaEstruturaEtaria = objeto({
  metadata: objeto({
    schemaVersion: numero,
    referenceYear: numero,
    municipalityCount: numero,
    status: opcional(texto),
  }),
  municipalities: registro(
    objeto({
      populationTotal: numero,
      population16Plus: numero,
      bands: objeto({
        a16to17: numero,
        a18to24: numero,
        a25to39: numero,
        a40to59: numero,
        a60plus: numero,
      }),
    }),
  ),
});

export function parseAgeStructureDataset(bruto: unknown): AgeStructureDataset {
  return validar("age-structure.json", bruto, guardaEstruturaEtaria, (m) => ({
    metadata: {
      schemaVersion: numeroDe(m, "schemaVersion", 1),
      referenceYear: numeroDe(m, "referenceYear"),
      municipalityCount: 0,
      status: "pendente",
    },
    municipalities: {},
  }));
}

const guardaAlfabetizacao = objeto({
  metadata: objeto({
    schemaVersion: numero,
    referenceYear: opcional(numero),
    municipalityCount: numero,
    status: opcional(texto),
  }),
  municipalities: registro(
    objeto({ literate15Plus: numero, population15Plus: numero, literacyRate: numero }),
  ),
});

export function parseLiteracyDataset(bruto: unknown): LiteracyDataset {
  return validar("literacy.json", bruto, guardaAlfabetizacao, (m) => ({
    metadata: {
      schemaVersion: numeroDe(m, "schemaVersion", 1),
      referenceYear: numeroDe(m, "referenceYear"),
      municipalityCount: 0,
      status: "pendente",
    },
    municipalities: {},
  }));
}

const guardaEleicoes = objeto({
  metadata: objeto({
    state: texto,
    status: opcional(texto),
    years: lista(numero),
    offices: lista(texto),
    rounds: lista(numero),
    source: texto,
    dataset: texto,
    sourceUrl: texto,
    processedAtUtc: texto,
    municipalityCount: numero,
    contestCount: numero,
    municipalResultCount: numero,
    sourceRows: numero,
    selectedRows: numero,
    privacyLevel: texto,
    inputFiles: registro(arquivoDeEntrada),
  }),
  contests: lista(
    objeto({
      id: texto,
      electionYear: numero,
      round: numero,
      officeCode: numero,
      officeName: texto,
      electionDate: texto,
      generatedAt: texto,
      stateValidVotes: numero,
      municipalityCount: numero,
      candidates: lista(
        objeto({
          id: texto,
          number: texto,
          ballotName: texto,
          fullName: texto,
          party: texto,
          partyName: texto,
          registrationStatus: texto,
          resultStatus: texto,
          stateVotes: numero,
          stateSharePct: numero,
          stateRank: numero,
          municipalitiesWon: numero,
        }),
      ),
      municipalities: registro(
        objeto({ validVotes: numero, winnerCandidateId: texto, votes: registro(numero) }),
      ),
    }),
  ),
});

export function parseElectionDataset(bruto: unknown): ElectionDataset {
  return validar("election-history.json", bruto, guardaEleicoes, (m) => ({
    metadata: {
      state: textoDe(m, "state"),
      status: "pendente",
      years: [],
      offices: [],
      rounds: [],
      source: textoDe(m, "source"),
      dataset: textoDe(m, "dataset"),
      sourceUrl: textoDe(m, "sourceUrl"),
      processedAtUtc: textoDe(m, "processedAtUtc"),
      municipalityCount: 0,
      contestCount: 0,
      municipalResultCount: 0,
      sourceRows: 0,
      selectedRows: 0,
      privacyLevel: textoDe(m, "privacyLevel"),
      inputFiles: {},
    },
    contests: [],
  }));
}

const guardaEspectro = objeto({
  metadata: objeto({
    schemaVersion: numero,
    title: texto,
    description: texto,
    scale: objeto({
      minimum: numero,
      maximum: numero,
      minimumLabel: texto,
      maximumLabel: texto,
    }),
    blockThresholds: objeto({ leftMaximum: numero, rightMinimum: numero, rationale: texto }),
    waveByElectionYear: registro(numero),
    waves: lista(
      objeto({
        year: numero,
        respondents: numero,
        institution: texto,
        citation: texto,
        doi: texto,
        url: texto,
      }),
    ),
    limitations: lista(texto),
  }),
  parties: lista(
    objeto({
      code: texto,
      name: texto,
      tseNumbers: lista(numero),
      aliases: lista(texto),
      scores: registro(nulo(numero)),
      derivedFrom: opcional(registro(lista(texto))),
      absorbed: opcional(lista(texto)),
      mergedInto: opcional(texto),
      mergedYear: opcional(numero),
      note: opcional(texto),
    }),
  ),
});

export function parsePartySpectrumRegistry(bruto: unknown): PartySpectrumRegistry {
  const erros: string[] = [];
  if (guardaEspectro(bruto, "party-spectrum.json", erros)) return bruto;
  throw new DadoInvalidoError("party-spectrum.json", erros);
}

const guardaVotosPorPartido = objeto({
  metadata: objeto({ schemaVersion: numero, municipalityCount: numero }),
  contests: lista(
    objeto({
      id: texto,
      electionYear: numero,
      round: numero,
      officeCode: numero,
      officeName: texto,
      stateTotalVotes: numero,
      municipalities: registro(objeto({ totalVotes: numero, votes: registro(numero) })),
    }),
  ),
});

export function parsePartyVotesDataset(bruto: unknown): PartyVotesDataset {
  return validar("party-votes.json", bruto, guardaVotosPorPartido, (m) => ({
    metadata: { schemaVersion: numeroDe(m, "schemaVersion", 1), municipalityCount: 0 },
    contests: [],
  }));
}

const guardaCandidatura = objeto({
  metadata: objeto({
    schemaVersion: numero,
    state: texto,
    slug: texto,
    status: opcional(texto),
    nomeConsultado: opcional(texto),
    processedAtUtc: opcional(texto),
    pleitos: numero,
    anos: lista(numero),
    cargos: lista(texto),
    anosSemDado: opcional(lista(texto)),
    anosSemCadastroDeLocais: opcional(lista(numero)),
    source: opcional(texto),
    sourceUrl: opcional(texto),
    candidatesUrl: opcional(texto),
    privacyLevel: opcional(texto),
    note: opcional(texto),
  }),
  contests: lista(
    objeto({
      id: texto,
      electionYear: numero,
      officeCode: numero,
      officeName: texto,
      round: numero,
      electionDates: opcional(lista(texto)),
      candidatura: objeto({
        sqCandidato: texto,
        nomeCompleto: texto,
        nomeUrna: texto,
        partido: texto,
        numero: texto,
        situacaoCandidatura: texto,
        resultado: texto,
      }),
      votosNoEstado: numero,
      posicaoNoEstado: nulo(numero),
      candidaturasNoPleito: numero,
      municipiosComVoto: numero,
      concentracaoPercentual: objeto({ top5: numero, top10: numero, top20: numero }),
      votosSemLocalDeVotacao: numero,
      temRecorteSubmunicipal: booleano,
      municipios: registro(
        objeto({
          nome: texto,
          votos: numero,
          validos: numero,
          percentualValidos: nulo(numero),
          votosDoPartido: nulo(numero),
          percentualDoPartido: nulo(numero),
          posicaoNoMunicipio: nulo(numero),
          candidaturasComVoto: numero,
        }),
      ),
      locais: nulo(registro(numero)),
      bairros: nulo(registro(registro(numero))),
    }),
  ),
});

export function parseCandidateDataset(bruto: unknown): CandidateDataset {
  return validar("candidata-principal.json", bruto, guardaCandidatura, (m) => ({
    metadata: {
      schemaVersion: numeroDe(m, "schemaVersion", 1),
      state: textoDe(m, "state"),
      slug: textoDe(m, "slug"),
      status: "pendente",
      pleitos: 0,
      anos: [],
      cargos: [],
    },
    contests: [],
  }));
}

const guardaUmCadastro = objeto({
  id: texto,
  municipalityId: texto,
  municipalityName: texto,
  cepPrefix: texto,
  neighborhood: texto,
  latitude: nulo(numero),
  longitude: nulo(numero),
  geocodePrecision: literal("cep_centroid", "neighborhood", "municipality"),
  source: literal("field", "event", "digital", "referral"),
  followUpStatus: literal("pending", "contacted", "completed", "revoked"),
  consentAt: texto,
  consentChannel: texto,
  consentVersion: texto,
  retentionUntil: texto,
  createdAt: texto,
  revokedAt: nulo(texto),
});

const guardaCadastrosSinteticos = objeto({
  metadata: objeto({
    mode: literal("synthetic-demo", "api"),
    state: texto,
    referenceDate: texto,
    privacyThreshold: numero,
    recordCount: numero,
    municipalityCount: numero,
    generatedAt: texto,
    warning: texto,
  }),
  records: lista(guardaUmCadastro),
});

export function parseCampaignRegistrationDataset(bruto: unknown): CampaignRegistrationDataset {
  const erros: string[] = [];
  if (guardaCadastrosSinteticos(bruto, "campaign-registrations-demo.json", erros)) return bruto;
  throw new DadoInvalidoError("campaign-registrations-demo.json", erros);
}

export function parseLocalRegistrations(bruto: unknown): CampaignRegistration[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.filter((item): item is CampaignRegistration =>
    guardaUmCadastro(item, "localStorage", []),
  );
}

const qualquer: Guarda<unknown> = (_valor, _caminho, _erros): _valor is unknown => true;

const guardaEsquema: Guarda<EsquemaJson> = (valor, caminho, erros): valor is EsquemaJson =>
  objeto({
    type: opcional(texto),
    description: opcional(texto),
    enum: opcional(lista(qualquer)),
    properties: opcional(registro(guardaEsquema)),
    required: opcional(lista(texto)),
    additionalProperties: opcional(booleano),
    items: opcional(guardaEsquema),
    minimum: opcional(numero),
    maximum: opcional(numero),
    minItems: opcional(numero),
    maxItems: opcional(numero),
  })(valor, caminho, erros);

const guardaContrato = objeto({
  schemaVersion: numero,
  description: opcional(texto),
  tools: lista(objeto({ name: texto, description: texto, parameters: guardaEsquema })),
});

export function parseContratoFerramentas(bruto: unknown): ContratoFerramentas {
  const erros: string[] = [];
  if (guardaContrato(bruto, "agent-tools.json", erros)) return bruto;
  throw new DadoInvalidoError("agent-tools.json", erros);
}

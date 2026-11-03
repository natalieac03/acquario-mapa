/**
 * CSV da camada de locais e nome do arquivo.
 *
 * - Identificação da linha: bairro agregado ou local de votação; a cauda segue a
 *   MÉTRICA ATIVA. Célula vazia = valor ausente, 0 escrito = zero apurado (na medida
 *   da candidata, vazio = ela não era candidata ali).
 * - Exportação de voto da candidata não leva "onda_survey": a onda é do índice
 *   ideológico, que ali não está sendo medido.
 * - O nome do arquivo diz a medida: dois downloads do mesmo pleito com siglas
 *   diferentes não caem um por cima do outro.
 */
import type { PollingModel } from "../../types/pollingPlaces";
import { createCsv, formatCsvDecimal, type CsvCell } from "../csv.ts";
import { STATE_UF } from "../state.ts";

type Unidade = PollingModel["filteredUnits"][number];
type Colunas<Chave extends string> = Record<
  Chave,
  { cabecalho: string[]; celulas: (unit: Unidade, model: PollingModel) => CsvCell[] }
>;

function decimalOuVazio(valor: number | null) {
  return valor === null ? "" : formatCsvDecimal(valor);
}

const IDENTIDADE: Colunas<"neighborhoods" | "places"> = {
  neighborhoods: {
    cabecalho: [
      "bairro",
      "chave_bairro",
      "locais_agregados",
      "locais_com_coordenada",
      "secoes",
      "eleitorado",
      "latitude_centroide",
      "longitude_centroide",
    ],
    celulas: (unit) => [
      unit.neighborhood,
      unit.neighborhoodKey,
      unit.placeCount,
      unit.mappedPlaceCount,
      unit.sectionCount,
      unit.electorate,
      decimalOuVazio(unit.latitude),
      decimalOuVazio(unit.longitude),
    ],
  },
  places: {
    cabecalho: [
      "id_local",
      "zona_local",
      "local_de_votacao",
      "endereco",
      "bairro",
      "chave_bairro",
      "secoes",
      "eleitorado",
      "latitude",
      "longitude",
    ],
    celulas: (unit) => [
      unit.id,
      unit.zone,
      unit.name,
      unit.address,
      unit.neighborhood,
      unit.neighborhoodKey,
      unit.sectionCount,
      unit.electorate,
      decimalOuVazio(unit.latitude),
      decimalOuVazio(unit.longitude),
    ],
  },
};

const CAUDA: Colunas<PollingModel["metric"]> = {
  votosCandidata: {
    cabecalho: ["partido_da_candidata", "votos_da_candidata", "votos_por_mil_eleitores", "na_disputa", "posicao"],
    celulas: (unit, model) => [
      model.candidate?.partido ?? "",
      unit.candidateVotes === null ? "" : unit.candidateVotes,
      decimalOuVazio(unit.candidateVotesPerThousand),
      unit.candidateInScope ? "sim" : "nao",
      unit.rank,
    ],
  },
  votoPartido: {
    cabecalho: ["sigla", "votos_da_sigla", "percentual_da_sigla", "votos_apurados", "partido_mais_votado", "posicao"],
    celulas: (unit, model) => [
      model.partyCode,
      unit.partyVotes,
      decimalOuVazio(unit.partySharePct),
      unit.totalVotes,
      unit.leadingPartyCode,
      unit.rank,
    ],
  },
  indice: {
    cabecalho: [
      "indice_ideologico",
      "esquerda_pct",
      "centro_pct",
      "direita_pct",
      "votos_totais",
      "votos_com_nota",
      "votos_sem_nota",
      "cobertura_pct",
      "partido_mais_votado",
      "posicao",
    ],
    celulas: (unit) => [
      decimalOuVazio(unit.index),
      formatCsvDecimal(unit.blockSharePct.left),
      formatCsvDecimal(unit.blockSharePct.center),
      formatCsvDecimal(unit.blockSharePct.right),
      unit.totalVotes,
      unit.scoredVotes,
      unit.unscoredVotes,
      formatCsvDecimal(unit.coveragePct),
      unit.leadingPartyCode,
      unit.rank,
    ],
  },
};

export function createPollingCsv(model: PollingModel) {
  const identidade = IDENTIDADE[model.viewMode === "neighborhoods" ? "neighborhoods" : "places"];
  const cauda = CAUDA[model.metric];
  const isCandidate = model.metric === "votosCandidata";
  const headers = [
    "pleito",
    isCandidate ? "candidata" : "onda_survey",
    "codigo_ibge",
    "municipio",
    ...identidade.cabecalho,
    ...cauda.cabecalho,
  ];
  const rows = model.filteredUnits.map((unit) => [
    model.contestLabel,
    isCandidate ? (model.candidate?.nomeUrna ?? "") : model.waveYear,
    unit.ibgeCode,
    unit.municipalityName,
    ...identidade.celulas(unit, model),
    ...cauda.celulas(unit, model),
  ]);
  return createCsv(headers, rows);
}

export function getPollingCsvFilename(model: PollingModel) {
  const scope = model.municipalityId ?? STATE_UF;
  const mode = model.viewMode === "neighborhoods" ? "bairros" : "locais";
  const measure =
    model.metric === "votosCandidata"
      ? model.candidateRate
        ? "votos-candidata-por-mil"
        : "votos-candidata"
      : model.metric === "votoPartido" && model.partyCode
        ? `voto-${model.partyCode.toLowerCase()}`
        : "votacao";
  return `${mode}-${measure}-${scope}-${model.contestId || "pleito"}.csv`;
}


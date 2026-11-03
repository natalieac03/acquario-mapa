/**
 * Protege o modelo de cadastros de campanha sobre a base sintética de demonstração: a base é
 * minimizada (sem CEP completo), o modelo mantém todo município, distingue zero de ausência e
 * suprime grupos pequenos, e a exportação só leva agregados.
 * - Totais esperados são contados direto da base (não revogados), e os moldes vêm de registros
 *   reais da capital, para o teste não depender de números fixos além do tamanho da base.
 * - Filtro de bairro casa grafia com caixa e acento diferentes (a "suja" é sem acento e em
 *   maiúsculas) e bairro que não casa devolve recorte vazio, nunca tudo.
 * - Coordenadas do modelo de importação são negativas no Brasil inteiro: saem entre aspas e sem
 *   o apóstrofo que planilhas acrescentam, e o CSV antigo com apóstrofo ainda reimporta.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ESTADO } from "../../src/config/estado.ts";
import type { AgeStructureDataset } from "../../src/types/ageStructure.ts";
import type { ElectorateDataset } from "../../src/types/electorate.ts";
import type { LiteracyDataset } from "../../src/types/literacy.ts";
import type {
  CampaignRegistration,
  CampaignRegistrationDataset,
} from "../../src/types/registrations.ts";
import type { SocioeconomicDataset } from "../../src/types/socioeconomic.ts";
import {
  buildRegistrationModel,
  createRegistrationAggregateCsv,
  createRegistrationImportTemplateCsv,
  getDefaultRegistrationState,
  normalizeNeighborhoodKey,
  parseRegistrationImportCsv,
  sanitizeRegistrationState,
  toLocalRegistration,
} from "../../src/utils/registrations/index.ts";
import { buildTerritorialDataset } from "../../src/utils/socioeconomic.ts";
import { BASE_PENDENTE, INSTRUCAO_GERAR } from "./dadosPendentes.ts";

function loadData() {
  const registrations = JSON.parse(
    readFileSync(
      new URL("../../src/data/campaign-registrations-demo.json", import.meta.url),
      "utf8",
    ),
  ) as CampaignRegistrationDataset;
  const electorate = JSON.parse(
    readFileSync(new URL("../../src/data/electorate.json", import.meta.url), "utf8"),
  ) as ElectorateDataset;
  const socioeconomic = JSON.parse(
    readFileSync(new URL("../../src/data/socioeconomic.json", import.meta.url), "utf8"),
  ) as SocioeconomicDataset;
  const ageStructure = JSON.parse(
    readFileSync(new URL("../../src/data/age-structure.json", import.meta.url), "utf8"),
  ) as AgeStructureDataset;
  const literacy = JSON.parse(
    readFileSync(new URL("../../src/data/literacy.json", import.meta.url), "utf8"),
  ) as LiteracyDataset;
  return {
    registrations,
    municipalities: Object.values(
      buildTerritorialDataset(electorate, socioeconomic, ageStructure, literacy)
        .municipalities,
    ),
  };
}

const CAPITAL = ESTADO.capital;

function totalNaBase(records: CampaignRegistration[], municipalityId: string): number {
  return records.filter(
    (record) => record.municipalityId === municipalityId && record.revokedAt === null,
  ).length;
}

function registroDaCapital(records: CampaignRegistration[]): CampaignRegistration {
  const registro = records.find((record) => record.municipalityId === CAPITAL.codigoIbge);
  assert.ok(registro, "a base sintética precisa ter cadastros na capital");
  return registro;
}

function bairroComAcento(records: CampaignRegistration[]) {
  const contagem = new Map<string, { municipalityId: string; neighborhood: string; total: number }>();
  for (const record of records) {
    if (record.neighborhood.normalize("NFD") === record.neighborhood) continue;
    const chave = `${record.municipalityId}|${record.neighborhood}`;
    const atual = contagem.get(chave) ?? {
      municipalityId: record.municipalityId,
      neighborhood: record.neighborhood,
      total: 0,
    };
    atual.total += 1;
    contagem.set(chave, atual);
  }
  const escolhido = [...contagem.values()].sort((a, b) => b.total - a.total)[0];
  assert.ok(escolhido, "a base sintética precisa de um bairro acentuado");
  return escolhido;
}

function semAcentoMaiusculo(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
}

test("demonstração é sintética, minimizada e cobre bairros sem expor CEP completo", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const { registrations } = loadData();
  assert.equal(registrations.metadata.mode, "synthetic-demo");
  assert.equal(registrations.records.length, 306);
  assert.equal(registrations.metadata.municipalityCount, 18);
  for (const record of registrations.records) {
    assert.match(record.cepPrefix, /^\d{5}$/);
    assert.equal("name" in record, false);
    assert.equal("phone" in record, false);
    assert.equal("cpf" in record, false);
    assert.equal(Number(record.latitude?.toFixed(3)), record.latitude);
    assert.equal(Number(record.longitude?.toFixed(3)), record.longitude);
  }
});

test("modelo mantém todos os municípios, distingue zero e suprime grupos pequenos", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const { registrations, municipalities } = loadData();
  const state = getDefaultRegistrationState();
  const model = buildRegistrationModel(
    registrations.records,
    municipalities,
    state,
    registrations.metadata.referenceDate,
    registrations.metadata.privacyThreshold,
  );
  assert.equal(model.allItems.length, ESTADO.municipios);
  assert.equal(model.coveredMunicipalityCount, 18);
  assert.equal(model.validRecordCount, 306);
  assert.equal(
    model.bandCounts.reduce((total, count) => total + count, 0),
    18,
  );
  assert.ok(model.clusters.every((cluster) => cluster.count >= 5));
  assert.ok(model.suppressedClusterCount > 0);
  assert.equal(
    model.allItems.find((item) => item.municipality.ibgeCode === CAPITAL.codigoIbge)?.total,
    totalNaBase(registrations.records, CAPITAL.codigoIbge),
  );

  const molde = registroDaCapital(registrations.records);
  const centro = model.availableClusters.find(
    (cluster) =>
      cluster.municipalityId === CAPITAL.codigoIbge &&
      cluster.neighborhood === molde.neighborhood,
  );
  assert.ok(centro);
  const neighborhoodModel = buildRegistrationModel(
    registrations.records,
    municipalities,
    {
      ...state,
      municipalityId: centro.municipalityId,
      neighborhood: centro.neighborhood,
      cepPrefix: centro.cepPrefix,
    },
    registrations.metadata.referenceDate,
    registrations.metadata.privacyThreshold,
  );
  assert.equal(neighborhoodModel.coveredMunicipalityCount, 1);
  assert.equal(neighborhoodModel.validRecordCount, centro.count);
  assert.equal(
    neighborhoodModel.allItems.find(
      (item) => item.municipality.ibgeCode === CAPITAL.codigoIbge,
    )?.total,
    centro.count,
  );
});

test("estado inválido volta para filtros seguros e a última faixa permanece ativa", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.deepEqual(
    sanitizeRegistrationState({
      metricId: "inexistente",
      window: "365",
      sources: [],
      statuses: ["x"],
      activeBands: [],
      sortDirection: "lado",
    }),
    getDefaultRegistrationState(),
  );
});

test("exporta somente agregados e importa o modelo sem persistir CEP completo", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const { registrations, municipalities } = loadData();
  const state = getDefaultRegistrationState();
  const model = buildRegistrationModel(
    registrations.records,
    municipalities,
    state,
    registrations.metadata.referenceDate,
    registrations.metadata.privacyThreshold,
  );
  const aggregate = createRegistrationAggregateCsv(model, state);
  assert.match(aggregate, /"codigo_ibge"/);
  assert.doesNotMatch(aggregate, /"cep"/);
  assert.equal(aggregate.trim().split("\n").length, 19);

  const parsed = parseRegistrationImportCsv(createRegistrationImportTemplateCsv());
  assert.equal(parsed.length, 1);
  const cepDoModelo = parsed[0].cep;
  assert.match(cepDoModelo, /^\d{8}$/);
  const local = toLocalRegistration(parsed[0], "local-1");
  assert.equal(local.cepPrefix, cepDoModelo.slice(0, 5));
  assert.equal("cep" in local, false);
});

function newRecord(
  molde: CampaignRegistration,
  overrides: Partial<CampaignRegistration>,
): CampaignRegistration {
  return {
    id: "local-test",
    municipalityId: molde.municipalityId,
    municipalityName: molde.municipalityName,
    cepPrefix: molde.cepPrefix,
    neighborhood: molde.neighborhood,
    latitude: molde.latitude,
    longitude: molde.longitude,
    geocodePrecision: "cep_centroid",
    source: "field",
    followUpStatus: "pending",
    consentAt: "2026-08-20T12:00:00Z",
    consentChannel: "formulario_web",
    consentVersion: "v1",
    retentionUntil: "2027-08-20",
    createdAt: "2026-08-20T22:30:00-03:00",
    revokedAt: null,
    ...overrides,
  };
}

test("cadastro criado depois da data de referência conta no total do município", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const { registrations, municipalities } = loadData();
  const created = newRecord(registroDaCapital(registrations.records), {});
  const model = buildRegistrationModel(
    [...registrations.records, created],
    municipalities,
    getDefaultRegistrationState(),
    registrations.metadata.referenceDate,
    registrations.metadata.privacyThreshold,
  );
  assert.equal(model.validRecordCount, registrations.records.length + 1);
  assert.equal(
    model.allItems.find((item) => item.municipality.ibgeCode === CAPITAL.codigoIbge)?.total,
    totalNaBase(registrations.records, CAPITAL.codigoIbge) + 1,
  );

  const recentModel = buildRegistrationModel(
    [...registrations.records, created],
    municipalities,
    { ...getDefaultRegistrationState(), window: "30" },
    registrations.metadata.referenceDate,
    registrations.metadata.privacyThreshold,
  );
  assert.ok(
    (recentModel.allItems.find((item) => item.municipality.ibgeCode === CAPITAL.codigoIbge)
      ?.total ?? 0) >= 1,
  );
});

test("filtro de bairro casa grafia com caixa e acento diferentes e funciona sem prefixo de CEP", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const { registrations, municipalities } = loadData();
  assert.equal(normalizeNeighborhoodKey("  JARDIM   ÁGUA  "), "jardim agua");

  const alvo = bairroComAcento(registrations.records);
  const grafiaSuja = semAcentoMaiusculo(alvo.neighborhood);
  assert.notEqual(grafiaSuja, alvo.neighborhood);
  const state = getDefaultRegistrationState();
  const neighborhoodOnly = buildRegistrationModel(
    registrations.records,
    municipalities,
    {
      ...state,
      municipalityId: alvo.municipalityId,
      neighborhood: grafiaSuja,
      cepPrefix: null,
    },
    registrations.metadata.referenceDate,
    registrations.metadata.privacyThreshold,
  );
  assert.equal(neighborhoodOnly.filteredRecordCount, alvo.total);
  assert.equal(
    neighborhoodOnly.allItems.find(
      (item) => item.municipality.ibgeCode === alvo.municipalityId,
    )?.total,
    alvo.total,
  );

  const cluster = neighborhoodOnly.availableClusters.find(
    (item) =>
      item.municipalityId === alvo.municipalityId &&
      item.neighborhoodKey === normalizeNeighborhoodKey(alvo.neighborhood),
  );
  assert.ok(cluster);
  assert.equal(cluster.neighborhood, alvo.neighborhood);
  const withPrefix = buildRegistrationModel(
    registrations.records,
    municipalities,
    {
      ...state,
      municipalityId: cluster.municipalityId,
      neighborhood: alvo.neighborhood.toLowerCase(),
      cepPrefix: cluster.cepPrefix,
    },
    registrations.metadata.referenceDate,
    registrations.metadata.privacyThreshold,
  );
  assert.equal(withPrefix.validRecordCount, cluster.count);
  assert.equal(withPrefix.filteredRecordCount, cluster.count);
});

test("seleção de bairro que não casa devolve recorte vazio, nunca tudo", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const { registrations, municipalities } = loadData();
  const model = buildRegistrationModel(
    registrations.records,
    municipalities,
    {
      ...getDefaultRegistrationState(),
      municipalityId: CAPITAL.codigoIbge,
      neighborhood: "Bairro Que Não Existe",
      cepPrefix: null,
    },
    registrations.metadata.referenceDate,
    registrations.metadata.privacyThreshold,
  );
  assert.equal(model.filteredRecordCount, 0);
  assert.equal(model.validRecordCount, 0);
  assert.equal(model.coveredMunicipalityCount, 0);
  assert.deepEqual(model.filteredItems, []);
  assert.deepEqual(model.clusters, []);
});

test("estado antigo do localStorage é normalizado antes de filtrar", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const molde = registroDaCapital(loadData().registrations.records);
  const sanitized = sanitizeRegistrationState({
    ...getDefaultRegistrationState(),
    municipalityId: CAPITAL.codigoIbge,
    neighborhood: `  ${molde.neighborhood.split(" ").join("   ")}  `,
    cepPrefix: molde.cepPrefix,
  });
  assert.equal(sanitized.neighborhood, molde.neighborhood);
  assert.equal(sanitized.cepPrefix, molde.cepPrefix);

  const prefixOnly = sanitizeRegistrationState({
    ...getDefaultRegistrationState(),
    municipalityId: CAPITAL.codigoIbge,
    neighborhood: null,
    cepPrefix: molde.cepPrefix,
  });
  assert.equal(prefixOnly.cepPrefix, molde.cepPrefix);
});

test("coordenadas negativas exportam limpas e o CSV antigo com apóstrofo reimporta", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const template = createRegistrationImportTemplateCsv();
  const coordenadas = [...template.matchAll(/"(-\d+,\d+)"/g)].map((match) => match[1]);
  assert.equal(coordenadas.length, 2);
  assert.doesNotMatch(template, /'-\d/);
  const [latitude, longitude] = coordenadas.map((valor) => Number(valor.replace(",", ".")));

  const parsed = parseRegistrationImportCsv(template);
  assert.equal(parsed[0].latitude, latitude);
  assert.equal(parsed[0].longitude, longitude);

  let legacy = template;
  for (const valor of coordenadas) legacy = legacy.replace(`"${valor}"`, `"'${valor}"`);
  assert.notEqual(legacy, template);
  const legacyParsed = parseRegistrationImportCsv(legacy);
  assert.equal(legacyParsed[0].latitude, latitude);
  assert.equal(legacyParsed[0].longitude, longitude);
});

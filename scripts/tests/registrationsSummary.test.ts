/**
 * Protege o modo "api" dos cadastros: o navegador só vê o agregado do servidor. O resumo é
 * montado à mão com os mesmos campos que o backend devolve (backend/tests/
 * test_registrations_privacy.py).
 * - Município com 1 a 4 cadastros vem oculto (contagens null): não aparece no seletor e o
 *   recorte nele não revela contagem; sem recorte, o total do estado é o do servidor, ocultos
 *   incluídos. Bairro usa só os clusters visíveis, com caixa e acento normalizados.
 * - O hook só pede o resumo: GET da listagem (com query string) não pode existir nele.
 * - O agente recebe o modo real e o resumo (nunca "synthetic-demo" fixo) e, com base real, não
 *   avisa de base sintética.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ESTADO } from "../../src/config/estado.ts";
import type { AgeStructureDataset } from "../../src/types/ageStructure.ts";
import type { ElectionDataset } from "../../src/types/elections.ts";
import type { ElectorateDataset } from "../../src/types/electorate.ts";
import type { LiteracyDataset } from "../../src/types/literacy.ts";
import type { RegistrationApiSummary } from "../../src/types/registrations.ts";
import type { SocioeconomicDataset } from "../../src/types/socioeconomic.ts";
import type { PartySpectrumRegistry } from "../../src/types/spectrum.ts";
import { criarContextoAgente, executarFerramenta } from "../../src/utils/agent/index.ts";
import {
  buildRegistrationModelFromSummary,
  getDefaultRegistrationState,
  registrationSummaryQuery,
} from "../../src/utils/registrations/index.ts";
import { buildTerritorialDataset } from "../../src/utils/socioeconomic.ts";

function json<T>(relativo: string): T {
  return JSON.parse(readFileSync(new URL(`../../${relativo}`, import.meta.url), "utf8")) as T;
}

const eleitorado = json<ElectorateDataset>("src/data/electorate.json");
const municipios = Object.values(
  buildTerritorialDataset(
    eleitorado,
    json<SocioeconomicDataset>("src/data/socioeconomic.json"),
    json<AgeStructureDataset>("src/data/age-structure.json"),
    json<LiteracyDataset>("src/data/literacy.json"),
  ).municipalities,
);
const [, segundo, terceiro] = Object.values(eleitorado.municipalities).sort(
  (a, b) => a.stateRank - b.stateRank,
);
const CAPITAL = ESTADO.capital.codigoIbge;

const RESUMO: RegistrationApiSummary = {
  privacy_threshold: 5,
  reference_date: "2026-11-02",
  window: "all",
  recent_days: 30,
  total_active: 23,
  municipality_count: 3,
  suppressed_municipality_count: 1,
  suppressed_cluster_count: 2,
  by_status: { pending: 9, contacted: 11, completed: null },
  by_source: { field: 20, event: null },
  municipalities: [
    { municipality_ibge_code: CAPITAL, municipality_name: ESTADO.capital.nome, count: 14, recent_count: 6, pending_count: 5 },
    { municipality_ibge_code: segundo.ibgeCode, municipality_name: segundo.name, count: 6, recent_count: 2, pending_count: 3 },
    { municipality_ibge_code: terceiro.ibgeCode, municipality_name: terceiro.name, count: null, recent_count: null, pending_count: null },
  ],
  clusters: [
    { municipality_ibge_code: CAPITAL, municipality_name: ESTADO.capital.nome, neighborhood: "Setor Universitário", cep_prefix: "74605", latitude: -16.68, longitude: -49.25, count: 8, recent_count: 4, pending_count: 3 },
    { municipality_ibge_code: CAPITAL, municipality_name: ESTADO.capital.nome, neighborhood: "Setor Bueno", cep_prefix: "74210", latitude: -16.7, longitude: -49.27, count: 6, recent_count: 2, pending_count: 2 },
  ],
};

test("a URL do resumo leva janela, fontes e status, e nunca 'revoked'", () => {
  const query = new URLSearchParams(
    registrationSummaryQuery({
      window: "30",
      sources: ["field", "event"],
      statuses: ["pending", "revoked"],
    }),
  );
  assert.equal(query.get("window"), "30");
  assert.deepEqual(query.getAll("sources"), ["field", "event"]);
  assert.deepEqual(query.getAll("statuses"), ["pending"]);
});

test("município oculto pelo servidor fica sem faixa e marcado, nunca como contagem", () => {
  const modelo = buildRegistrationModelFromSummary(RESUMO, municipios, getDefaultRegistrationState());
  const porCodigo = new Map(modelo.allItems.map((item) => [item.municipality.ibgeCode, item]));

  assert.equal(porCodigo.get(CAPITAL)?.total, 14);
  assert.equal(porCodigo.get(CAPITAL)?.recent, 6);
  assert.equal(porCodigo.get(segundo.ibgeCode)?.total, 6);
  const oculto = porCodigo.get(terceiro.ibgeCode)!;
  assert.equal(oculto.suppressed, true);
  assert.equal(oculto.total, 0);
  assert.equal(oculto.band, null);
  assert.equal(modelo.suppressedMunicipalityCount, 1);
  assert.equal(modelo.coveredMunicipalityCount, 2);
  assert.equal(modelo.validRecordCount, 23);
  assert.equal(modelo.pendingRecordCount, 9);
  assert.deepEqual(
    modelo.availableMunicipalities.map((item) => item.municipalityId).sort(),
    [CAPITAL, segundo.ibgeCode].sort(),
  );
});

test("recorte de bairro usa os clusters visíveis, com caixa e acento normalizados", () => {
  const modelo = buildRegistrationModelFromSummary(RESUMO, municipios, {
    ...getDefaultRegistrationState(),
    municipalityId: CAPITAL,
    neighborhood: "SETOR UNIVERSITARIO",
    cepPrefix: null,
  });
  assert.equal(modelo.validRecordCount, 8);
  assert.equal(modelo.clusters.length, 1);
  assert.equal(
    modelo.allItems.find((item) => item.municipality.ibgeCode === CAPITAL)?.total,
    8,
  );

  const vazio = buildRegistrationModelFromSummary(RESUMO, municipios, {
    ...getDefaultRegistrationState(),
    municipalityId: CAPITAL,
    neighborhood: "Bairro Abaixo do Limiar",
    cepPrefix: null,
  });
  assert.equal(vazio.validRecordCount, 0);
  assert.deepEqual(vazio.clusters, []);
});

test("recorte por município oculto não revela contagem", () => {
  const modelo = buildRegistrationModelFromSummary(RESUMO, municipios, {
    ...getDefaultRegistrationState(),
    municipalityId: terceiro.ibgeCode,
  });
  assert.equal(modelo.validRecordCount, 0);
  assert.equal(modelo.suppressedMunicipalityCount, 1);
});

test("no modo api o hook só pede o resumo, nunca a listagem individual", () => {
  const fonte = readFileSync(
    new URL("../../src/hooks/useCampaignRegistrations.ts", import.meta.url),
    "utf8",
  );
  assert.match(fonte, /\/registrations\/summary\?\$\{query\}/);
  assert.doesNotMatch(fonte, /["`]\/registrations\?/);
  assert.match(fonte, /configuredMode === "api" \? \[\]/);
});

test("o agente recebe o modo real e o resumo, nunca 'synthetic-demo' fixo", () => {
  const fonte = readFileSync(
    new URL("../../src/components/mapa/useDadosDoAgente.ts", import.meta.url),
    "utf8",
  );
  assert.match(fonte, /mode: registrations\.mode,/);
  assert.doesNotMatch(fonte, /mode: "synthetic-demo" as const/);
  assert.match(fonte, /cadastrosResumo: cadastrosParaAgente\(registrations\.summary, PUBLIC_DEMO\)/);
});

function contextoApi() {
  return criarContextoAgente({
    eleitorado,
    socioeconomico: json<SocioeconomicDataset>("src/data/socioeconomic.json"),
    estruturaEtaria: json<AgeStructureDataset>("src/data/age-structure.json"),
    alfabetizacao: json<LiteracyDataset>("src/data/literacy.json"),
    eleicoes: json<ElectionDataset>("src/data/election-history.json"),
    registroPartidos: json<PartySpectrumRegistry>("src/data/party-spectrum.json"),
    cadastros: {
      metadata: {
        mode: "api",
        state: ESTADO.uf,
        referenceDate: RESUMO.reference_date,
        privacyThreshold: RESUMO.privacy_threshold,
        recordCount: 0,
        municipalityCount: 0,
        generatedAt: RESUMO.reference_date,
        warning: "Recorte agregado; nunca expõe cadastro individual.",
      },
      records: [],
    },
    cadastrosResumo: RESUMO,
  });
}

test("agente no modo api responde por município a partir do resumo", async () => {
  const resposta = await executarFerramenta("cadastros_agregados", { limite: 50 }, contextoApi());
  assert.equal(resposta.ok, true);
  if (!resposta.ok) return;
  const linhas = resposta.dados as Array<{ codigoIbge: string; cadastros: number }>;
  assert.deepEqual(
    linhas.map((linha) => [linha.codigoIbge, linha.cadastros]),
    [
      [CAPITAL, 14],
      [segundo.ibgeCode, 6],
    ],
  );
  assert.equal(resposta.resumo?.gruposSuprimidos, 1);
  assert.equal(resposta.resumo?.modo, "api");
  assert.ok(!resposta.avisos.some((aviso) => aviso.includes("sintéticos")));
});

test("agente no modo api responde por bairro com os clusters visíveis", async () => {
  const resposta = await executarFerramenta(
    "cadastros_agregados",
    { agrupamento: "bairro", limite: 50 },
    contextoApi(),
  );
  assert.equal(resposta.ok, true);
  if (!resposta.ok) return;
  const linhas = resposta.dados as Array<{ bairro: string; cadastros: number }>;
  assert.deepEqual(
    linhas.map((linha) => [linha.bairro, linha.cadastros]),
    [
      ["Setor Universitário", 8],
      ["Setor Bueno", 6],
    ],
  );
  assert.equal(resposta.resumo?.gruposSuprimidos, 2);
  for (const linha of linhas) assert.ok(linha.cadastros >= 5);
});

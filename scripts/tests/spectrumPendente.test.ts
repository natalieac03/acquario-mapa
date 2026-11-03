/**
 * Espectro com TODOS os snapshots pendentes, o estado em que uma instalação nova
 * sobe antes de gerar_dados.sh. Payloads sintéticos inline (como em
 * electionsPendentes.test.ts): nada depende de src/data e nenhum teste é pulado.
 *
 * Contrato: lista de pleitos vazia é resultado VÁLIDO dos motores puros, sem
 * fabricar pleito; o estado padrão fica neutro (contestId vazio) e a sanitização
 * de um estado salvo por uma instalação COM dados sobrevive à lista vazia. Quem
 * monta tela (MunicipalityLayer/SpectrumPanel) trata o modelo como null declarado
 * e nunca chama o construtor com lista vazia. O registro de notas por partido NÃO
 * é placeholder (é versionado e existe desde o primeiro clone): é a assimetria
 * registro presente + votos ausentes que os testes reproduzem.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ESTADO } from "../../src/config/estado.ts";
import type { ElectionDataset } from "../../src/types/elections.ts";
import type { PartyVotesDataset } from "../../src/types/registrations.ts";
import type { PartySpectrumRegistry } from "../../src/types/spectrum.ts";
import {
  buildSpectrumContests,
  getDefaultSpectrumState,
  sanitizeSpectrumState,
} from "../../src/utils/spectrum/index.ts";

const ELEICOES_PENDENTES: ElectionDataset = {
  metadata: {
    state: ESTADO.uf,
    status: "pendente",
    years: [],
    offices: [],
    rounds: [],
    source: "TSE",
    dataset: "Votação por seção",
    sourceUrl: "https://dadosabertos.tse.jus.br/",
    processedAtUtc: "1970-01-01T00:00:00+00:00",
    municipalityCount: 0,
    contestCount: 0,
    municipalResultCount: 0,
    sourceRows: 0,
    selectedRows: 0,
    privacyLevel: "Resultados públicos agregados por município.",
    inputFiles: {},
  },
  contests: [],
} as unknown as ElectionDataset;

const VOTOS_PARTIDO_PENDENTES: PartyVotesDataset = {
  metadata: {
    schemaVersion: 1,
    state: ESTADO.uf,
    status: "pendente",
    municipalityCount: 0,
    contestCount: 0,
  },
  contests: [],
} as unknown as PartyVotesDataset;

const REGISTRO: PartySpectrumRegistry = JSON.parse(
  readFileSync(
    new URL("../../src/data/party-spectrum.json", import.meta.url),
    "utf8",
  ),
) as PartySpectrumRegistry;

test("snapshots pendentes produzem lista de pleitos vazia, sem fabricar pleito", () => {
  const contests = buildSpectrumContests(
    ELEICOES_PENDENTES,
    VOTOS_PARTIDO_PENDENTES,
    REGISTRO,
  );
  assert.deepEqual(contests, []);
});

test("estado padrão com lista vazia é neutro — contestId vazio, nunca inventado", () => {
  const state = getDefaultSpectrumState([]);
  assert.equal(state.contestId, "");
  assert.equal(state.comparisonContestId, null);
});

test("sanitização de estado guardado sobrevive à lista vazia", () => {
  const guardado = {
    contestId: "2022-3-1",
    metricId: "shift",
    comparisonContestId: "2018-3-1",
    bandMode: "quantile",
    activeBands: [0, 1],
    sortDirection: "asc",
  };
  const state = sanitizeSpectrumState(guardado, []);
  assert.equal(state.contestId, "");
  assert.equal(state.comparisonContestId, null);
});

/**
 * Protege a métrica da camada de locais: índice ideológico 0–10 (padrão) ou percentual de
 * voto de uma sigla, as duas em QUALQUER cargo. Quem escolhe a medida é a sigla em foco, não
 * o cargo; a terceira medida (votos da candidata) é coberta em pollingcandidata.test.ts.
 * - Índice usa faixas e paleta divergente do espectro; percentual usa faixas fixas 0–100 e
 *   rampa sequencial. A explicação da tela muda com a medida e lembra que o índice existe.
 * - Ausência × zero: local sem voto apurado não tem denominador (null, cinza, fora do ranking,
 *   das faixas e do CSV); voto apurado sem a sigla é 0% de verdade. Sigla sem nota no survey
 *   tira o índice mas não o percentual. Bairro soma votos antes de dividir.
 * - Sigla sem voto no pleito cede à mais votada; apagar a sigla volta ao índice; sem arquivo
 *   de votos nada é inventado e a medida escolhida é mantida.
 * - CSV e PNG acompanham a medida ativa (sem coluna de índice numa exportação de percentual).
 * - Payload sintético e inline (nunca pulado por falta de ETL); só o registro de partidos é real.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type {
  PollingPlace,
  PollingState,
} from "../../src/types/pollingPlaces.ts";
import type {
  PartySpectrumRegistry,
  SpectrumSourceContest,
} from "../../src/types/spectrum.ts";
import { buildPollingMapExport } from "../../src/utils/mapExport/index.ts";
import { MISSING_DATA_COLOR } from "../../src/utils/electorate.ts";
import {
  buildPollingModel,
  createPollingCsv,
  describePollingLayer,
  describePollingScope,
  formatPollingValue,
  getDefaultPollingState,
  getPollingBandLabel,
  getPollingCsvFilename,
  getPollingMetric,
  getPollingMetricColors,
  getPollingMetricShortLabel,
  getPollingRangeLabel,
  getPollingValueRatio,
  POLLING_METRICS,
  POLLING_SHARE_COLORS,
  POLLING_SHARE_THRESHOLDS,
  sanitizePollingState,
} from "../../src/utils/pollingPlaces/index.ts";
import { buildPartySpectrumIndex, SPECTRUM_COLORS } from "../../src/utils/spectrum/index.ts";
import { ESTADO } from "../../src/config/estado.ts";

const registry = JSON.parse(
  readFileSync(
    new URL("../../src/data/party-spectrum.json", import.meta.url),
    "utf8",
  ),
) as PartySpectrumRegistry;
const index = buildPartySpectrumIndex(registry);

const presidente: SpectrumSourceContest = {
  id: "elections:2022-1-1",
  electionYear: 2022,
  round: 1,
  officeCode: 1,
  officeName: "Presidente",
  origin: "candidates",
  waveYear: 2022,
  stateTotalVotes: 0,
  municipalities: {},
};
const governador: SpectrumSourceContest = {
  ...presidente,
  id: "elections:2022-3-1",
  officeCode: 3,
  officeName: "Governador",
};
const prefeito: SpectrumSourceContest = {
  ...presidente,
  id: "parties:2024-11-1",
  electionYear: 2024,
  officeCode: 11,
  officeName: "Prefeito",
  origin: "parties",
};
const vereador: SpectrumSourceContest = {
  ...prefeito,
  id: "parties:2024-13-1",
  officeCode: 13,
  officeName: "Vereador",
};

function place(overrides: Partial<PollingPlace> & { id: string }): PollingPlace {
  return {
    ibgeCode: "5208707",
    municipalityName: "Goiânia",
    zone: 1,
    localCode: 1010,
    name: `Local ${overrides.id}`,
    address: "Rua Exemplo, 100",
    neighborhood: "Setor Central",
    neighborhoodKey: "setor central",
    cep: "74000",
    latitude: -16.68,
    longitude: -49.25,
    sectionCount: 8,
    electorate: 1000,
    ...overrides,
  };
}

const escola = place({ id: "10010-1-1010", name: "Escola Central", electorate: 4000 });
const clube = place({
  id: "10010-1-1020",
  name: "Clube do PL",
  neighborhood: "Setor Bueno",
  neighborhoodKey: "setor bueno",
  electorate: 1200,
  latitude: -16.7,
  longitude: -49.27,
});
const semApuracao = place({
  id: "10010-2-2010",
  name: "Ginásio Sem Apuração",
  neighborhood: "Setor Oeste",
  neighborhoodKey: "setor oeste",
  zone: 2,
  electorate: 900,
  latitude: -16.66,
  longitude: -49.28,
});
const semNota = place({
  id: "10010-2-2020",
  name: "Escola Sem Nota",
  neighborhood: "Setor Oeste",
  neighborhoodKey: "setor oeste",
  zone: 2,
  electorate: 700,
  latitude: -16.65,
  longitude: -49.29,
});
const anapolis = place({
  id: "20020-3-1010",
  ibgeCode: "5201108",
  municipalityName: "Anápolis",
  name: "Escola Anápolis",
  neighborhood: "Centro",
  neighborhoodKey: "centro",
  electorate: 2000,
  latitude: -16.32,
  longitude: -48.95,
});

const places = [escola, clube, semApuracao, semNota, anapolis];
const votes: Record<string, Record<string, number>> = {
  [escola.id]: { PT: 700, PL: 300 },
  [clube.id]: { PL: 500 },
  [semNota.id]: { XPTO: 200 },
  [anapolis.id]: { PT: 100, PL: 900 },
};

function buildState(overrides: Partial<PollingState> = {}): PollingState {
  return { ...getDefaultPollingState([presidente]), ...overrides };
}

function buildModel(
  contest: SpectrumSourceContest,
  overrides: Partial<PollingState> = {},
) {
  return buildPollingModel({
    places,
    votes,
    index,
    registry,
    contest,
    state: buildState({ contestId: contest.id, ...overrides }),
  });
}

test("todo cargo abre no índice ideológico, inclusive Presidente e Governador", () => {
  assert.equal(getPollingMetric(null), "indice");
  assert.equal(getPollingMetric(undefined), "indice");
  assert.equal(getPollingMetric(""), "indice");
  assert.deepEqual(
    POLLING_METRICS.map((option) => option.id),
    ["indice", "votoPartido", "votosCandidata"],
  );

  for (const contest of [presidente, governador, prefeito, vereador]) {
    const model = buildModel(contest);
    assert.equal(model.metric, "indice");
    assert.equal(model.partyCode, "");
    const unit = model.units.find((item) => item.id === escola.id)!;
    assert.equal(unit.partySharePct, null);
    assert.ok(Math.abs((unit.index as number) - 4.516) < 1e-9);
    assert.equal(unit.value, unit.index);
    assert.deepEqual(model.thresholds, [2.25, 4.5, 5.5, 7.75]);
    assert.equal(getPollingMetricColors(model.metric), SPECTRUM_COLORS);
    assert.equal(getPollingMetricShortLabel(model.metric, model.partyCode), "índice 0–10");
    assert.equal(getPollingBandLabel(model.metric, model.thresholds, 0), "Mais à esquerda");
    assert.ok(describePollingLayer(model).includes("índice ideológico 0–10"));
    assert.ok(describePollingScope(model).includes("índice agregado"));
    assert.deepEqual(
      model.partyOptions.map((option) => option.code),
      ["PL", "PT", "XPTO"],
    );
  }
});

test("escolher uma sigla troca a medida, também em qualquer cargo", () => {
  assert.equal(getPollingMetric("PT"), "votoPartido");

  const vereadorComSigla = buildModel(vereador, { partyCode: "PT" });
  assert.equal(vereadorComSigla.metric, "votoPartido");
  assert.equal(vereadorComSigla.partyCode, "PT");
  assert.equal(
    vereadorComSigla.units.find((item) => item.id === escola.id)!.value,
    70,
  );
  assert.equal(buildModel(vereador).metric, "indice");

  const model = buildModel(presidente, { partyCode: "PL" });
  assert.equal(model.metric, "votoPartido");
  assert.equal(model.officeName, "Presidente");
  assert.equal(model.partyCode, "PL");
  assert.deepEqual(
    model.partyOptions.map((option) => [option.code, option.votes]),
    [
      ["PL", 1700],
      ["PT", 800],
      ["XPTO", 200],
    ],
  );
  assert.ok(Math.abs(model.partyOptions[0].sharePct - (1700 / 2700) * 100) < 1e-9);

  assert.deepEqual(model.thresholds, POLLING_SHARE_THRESHOLDS);
  assert.equal(getPollingMetricColors(model.metric), POLLING_SHARE_COLORS);
  assert.equal(getPollingMetricShortLabel(model.metric, model.partyCode), "% do PL");
  assert.equal(getPollingRangeLabel(model.metric, model.thresholds, 0), "Até 20,0%");
  assert.equal(
    getPollingRangeLabel(model.metric, model.thresholds, 4),
    "Acima de 80,0%",
  );

  const unit = model.units.find((item) => item.id === escola.id)!;
  assert.equal(unit.partyVotes, 300);
  assert.equal(unit.partySharePct, 30);
  assert.equal(unit.value, 30);
  assert.ok(Math.abs((unit.index as number) - 4.516) < 1e-9);

  const texto = describePollingLayer(model);
  assert.ok(texto.includes("PL"));
  assert.ok(texto.includes("distribuição de voto"));
  assert.ok(texto.includes("continua a um clique"));
  assert.ok(!texto.includes("Presidente"));
  assert.ok(!texto.includes("poucos nomes"));
  assert.ok(
    describePollingLayer(buildModel(presidente)).includes("índice ideológico 0–10"),
  );
  assert.ok(describePollingLayer(buildModel(vereador)).includes("índice ideológico 0–10"));
});

test("unidade sem denominador fica null e fora do ranking, jamais 0%", () => {
  const model = buildModel(presidente, { partyCode: "PT" });
  const vazio = model.units.find((item) => item.id === semApuracao.id)!;
  assert.equal(vazio.totalVotes, 0);
  assert.equal(vazio.partyVotes, 0);
  assert.equal(vazio.partySharePct, null);
  assert.equal(vazio.value, null);
  assert.equal(vazio.rank, 0);
  assert.ok(!model.filteredUnits.some((item) => item.id === semApuracao.id));
  assert.ok(model.filteredUnits.every((item) => item.value !== null));
  assert.equal(model.missingValueCount, 1);
  const bolha = model.bubbles.find((item) => item.id === semApuracao.id)!;
  assert.equal(bolha.value, null);
  assert.equal(bolha.color, MISSING_DATA_COLOR);
  assert.equal(bolha.focused, false);
  assert.equal(formatPollingValue(model.metric, null), "Sem voto apurado");
  assert.equal(
    model.bandCounts.reduce((total, count) => total + count, 0),
    model.units.length - 1,
  );
  assert.ok(!createPollingCsv(model).includes("Ginásio Sem Apuração"));
});

test("unidade com voto apurado e zero da sigla é 0 de verdade", () => {
  const model = buildModel(presidente, { partyCode: "PT" });
  const clubeUnit = model.units.find((item) => item.id === clube.id)!;
  assert.equal(clubeUnit.totalVotes, 500);
  assert.equal(clubeUnit.partyVotes, 0);
  assert.equal(clubeUnit.partySharePct, 0);
  assert.equal(clubeUnit.value, 0);
  assert.equal(clubeUnit.band, 0);
  assert.ok(clubeUnit.rank > 0);
  assert.ok(model.filteredUnits.some((item) => item.id === clube.id));
  assert.equal(formatPollingValue(model.metric, 0), "0,0%");
  assert.notEqual(formatPollingValue(model.metric, 0), formatPollingValue(model.metric, null));
  const bolhaZero = model.bubbles.find((item) => item.id === clube.id)!;
  assert.equal(bolhaZero.color, POLLING_SHARE_COLORS[0]);
  assert.notEqual(bolhaZero.color, MISSING_DATA_COLOR);
  const linhas = createPollingCsv(model).trim().split("\n");
  const linhaClube = linhas.find((linha) => linha.includes("Clube do PL"))!;
  assert.ok(linhaClube.includes('"PT";"0";"0";"500"'));

  const semNotaUnit = model.units.find((item) => item.id === semNota.id)!;
  assert.equal(semNotaUnit.index, null);
  assert.equal(semNotaUnit.partySharePct, 0);
  assert.equal(semNotaUnit.value, 0);
  assert.ok(semNotaUnit.rank > 0);
  assert.equal(model.missingIndexCount, 2);
  assert.equal(model.missingValueCount, 1);
});

test("trocar a sigla recalcula unidades, resumo, faixas e ranking", () => {
  const comPl = buildModel(presidente, { partyCode: "PL" });
  const comPt = buildModel(presidente, { partyCode: "PT" });

  const escolaPl = comPl.units.find((item) => item.id === escola.id)!;
  const escolaPt = comPt.units.find((item) => item.id === escola.id)!;
  assert.equal(escolaPl.value, 30);
  assert.equal(escolaPt.value, 70);
  assert.equal(escolaPl.band, 1);
  assert.equal(escolaPt.band, 3);

  const anapolisPl = comPl.units.find((item) => item.id === anapolis.id)!;
  const anapolisPt = comPt.units.find((item) => item.id === anapolis.id)!;
  assert.equal(anapolisPl.value, 90);
  assert.equal(anapolisPt.value, 10);

  assert.deepEqual(
    comPl.filteredUnits.map((item) => item.id),
    [clube.id, anapolis.id, escola.id, semNota.id],
  );
  assert.deepEqual(
    comPt.filteredUnits.map((item) => item.id),
    [escola.id, anapolis.id, clube.id, semNota.id],
  );

  assert.equal(comPl.summary.partyVotes, 1700);
  assert.ok(Math.abs((comPl.summary.partySharePct as number) - (1700 / 2700) * 100) < 1e-9);
  assert.equal(comPt.summary.partyVotes, 800);
  assert.ok(Math.abs((comPt.summary.partySharePct as number) - (800 / 2700) * 100) < 1e-9);
  assert.ok(describePollingScope(comPt).includes("PT"));
  assert.ok(!describePollingScope(comPt).includes("índice"));

  const goianiaPl = comPl.municipalityAggregates.find(
    (item) => item.ibgeCode === "5208707",
  )!;
  const goianiaPt = comPt.municipalityAggregates.find(
    (item) => item.ibgeCode === "5208707",
  )!;
  assert.equal(goianiaPl.totalVotes, 1700);
  assert.ok(Math.abs((goianiaPl.value as number) - (800 / 1700) * 100) < 1e-9);
  assert.ok(Math.abs((goianiaPt.value as number) - (700 / 1700) * 100) < 1e-9);

  const porBairro = buildModel(presidente, {
    partyCode: "PT",
    viewMode: "neighborhoods",
  });
  const oeste = porBairro.units.find((item) => item.id === "5208707|setor oeste")!;
  assert.equal(oeste.totalVotes, 200);
  assert.equal(oeste.partyVotes, 0);
  assert.equal(oeste.partySharePct, 0);
  assert.equal(oeste.placeCount, 2);
});

test("sigla escolhida sobrevive à troca de pleito, e some quando não tem voto", () => {
  assert.equal(buildModel(governador, { partyCode: "PT" }).partyCode, "PT");
  const inexistente = buildModel(presidente, { partyCode: "PSOL" });
  assert.equal(inexistente.partyCode, "PL");
  assert.ok(inexistente.filteredUnits.length > 0);
  assert.equal(buildModel(vereador, { partyCode: "PT" }).partyCode, "PT");
  const semSigla = buildModel(presidente, { partyCode: null });
  assert.equal(semSigla.metric, "indice");
  assert.equal(semSigla.partyCode, "");
  assert.ok(semSigla.filteredUnits.length > 0);

  const semVotos = buildPollingModel({
    places,
    votes: null,
    index,
    registry,
    contest: presidente,
    state: buildState({ contestId: presidente.id, partyCode: "PT" }),
  });
  assert.equal(semVotos.metric, "votoPartido");
  assert.deepEqual(semVotos.partyOptions, []);
  assert.equal(semVotos.partyCode, "");
  assert.ok(semVotos.units.every((item) => item.value === null));
  assert.equal(semVotos.filteredUnits.length, 0);
  assert.equal(semVotos.summary.partySharePct, null);
  assert.equal(semVotos.missingValueCount, semVotos.units.length);
});

test("estado guarda a sigla escolhida e descarta lixo", () => {
  assert.equal(getDefaultPollingState([presidente]).partyCode, null);
  assert.equal(
    getPollingMetric(getDefaultPollingState([presidente]).partyCode),
    "indice",
  );
  assert.equal(
    sanitizePollingState({ partyCode: "pt" }, [presidente]).partyCode,
    "PT",
  );
  assert.equal(
    sanitizePollingState({ partyCode: 42 }, [presidente]).partyCode,
    null,
  );
  assert.equal(
    sanitizePollingState({ partyCode: "<script>" }, [presidente]).partyCode,
    null,
  );
  assert.equal(sanitizePollingState(null, [presidente]).partyCode, null);
});

test("barrinha do ranking usa a escala certa de cada métrica", () => {
  assert.ok(Math.abs(getPollingValueRatio("indice", 5) - 0.5) < 1e-9);
  assert.ok(Math.abs(getPollingValueRatio("votoPartido", 50) - 0.5) < 1e-9);
  assert.equal(getPollingValueRatio("votoPartido", 0), 0);
  assert.equal(getPollingValueRatio("indice", null), 0);
});

test("CSV e PNG saem coerentes com a métrica ativa", () => {
  const model = buildModel(presidente, { partyCode: "PT" });
  const csv = createPollingCsv(model);
  const cabecalho = csv.trim().split("\n")[0];
  assert.ok(!cabecalho.includes("indice_ideologico"));
  assert.ok(!cabecalho.includes("esquerda_pct"));
  assert.ok(cabecalho.includes('"sigla";"votos_da_sigla";"percentual_da_sigla"'));
  assert.ok(csv.includes('"PT"'));
  assert.equal(
    getPollingCsvFilename(model),
    `locais-voto-pt-${ESTADO.uf.toLowerCase()}-2022-1-1.csv`,
  );
  assert.equal(
    getPollingCsvFilename(buildModel(vereador)),
    `locais-votacao-${ESTADO.uf.toLowerCase()}-2024-13-1.csv`,
  );
  const csvPresidenteIndice = createPollingCsv(buildModel(presidente));
  const cabecalhoIndice = csvPresidenteIndice.trim().split("\n")[0];
  assert.ok(cabecalhoIndice.includes("indice_ideologico"));
  assert.ok(cabecalhoIndice.includes("esquerda_pct"));
  assert.ok(!cabecalhoIndice.includes("percentual_da_sigla"));
  assert.equal(
    getPollingCsvFilename(buildModel(presidente)),
    `locais-votacao-${ESTADO.uf.toLowerCase()}-2022-1-1.csv`,
  );

  const png = buildPollingMapExport(model);
  assert.ok(png.title.includes("% de voto do PT"));
  assert.ok(!png.title.includes("ideológico"));
  assert.ok(!png.subtitle.includes("onda"));
  assert.ok(png.filename.startsWith("locais-voto-pt-"));
  assert.deepEqual(
    png.legend.slice(0, 5).map((item) => item.color),
    [...POLLING_SHARE_COLORS],
  );
  assert.ok(png.legend[0].label.startsWith("Até 20,0%"));
  const goiania = png.styleById.get("5208707")!;
  assert.ok(goiania.valueLabel.endsWith("%"));

  for (const contest of [vereador, presidente]) {
    const pngIndice = buildPollingMapExport(buildModel(contest));
    assert.equal(pngIndice.title, "Locais de votação · índice ideológico");
    assert.ok(pngIndice.subtitle.includes("onda"));
    assert.deepEqual(
      pngIndice.legend.slice(0, 5).map((item) => item.color),
      [...SPECTRUM_COLORS],
    );
  }
});

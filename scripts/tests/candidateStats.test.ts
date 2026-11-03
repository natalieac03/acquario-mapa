/**
 * Motor de estatísticas da candidata (candidateStats): trajetória, crescimento,
 * visão geral, % dos válidos, Pearson, scatter por indicador e CSVs.
 *
 * - Payloads SINTÉTICOS no shape de process_candidato_foco.py e do electorate.json:
 *   os snapshots de src/data são placeholders aqui e o motor tem de ser verificável
 *   antes de qualquer gerar_dados.sh. Nenhum teste é pulado.
 * - A carreira de exemplo vem fora de ordem cronológica de propósito (2020 com dois
 *   turnos) para provar que agrupamento e CSV ordenam sozinhos.
 * - Crescimento municipal só compara mesmo cargo e mesmo turno; sem par, null.
 * - Scatter: município sem indicador ou sem denominador sai do gráfico e é contado;
 *   o valor do indicador reusa a fórmula da aba Análise; abaixo de PEARSON_MIN_N
 *   o coeficiente é "amostra insuficiente", nunca um número frágil.
 */
import assert from "node:assert/strict";
import test from "node:test";
import type {
  CandidateContest,
  CandidateDataset,
  CandidateMunicipio,
  StatsIndicatorSource,
} from "../../src/types/candidate/index.ts";
import {
  buildCareerBest,
  buildCareerOverview,
  buildMunicipalGrowth,
  buildScatter,
  buildStatsProfiles,
  createScatterCsv,
  createTrajectoryCsv,
  getScatterCsvFilename,
  groupContests,
  isMunicipalContest,
  PEARSON_MIN_N,
  pctValidosNoEstado,
  pearson,
  STATS_INDICATORS,
} from "../../src/utils/candidateStats/index.ts";

function municipio(
  nome: string,
  votos: number,
  overrides: Partial<CandidateMunicipio> = {},
): CandidateMunicipio {
  return {
    nome,
    votos,
    validos: votos * 4,
    percentualValidos: 25,
    votosDoPartido: votos * 2,
    percentualDoPartido: 50,
    posicaoNoMunicipio: 1,
    candidaturasComVoto: 10,
    ...overrides,
  };
}

function contest(
  id: string,
  electionYear: number,
  overrides: Partial<CandidateContest> = {},
): CandidateContest {
  return {
    id,
    electionYear,
    officeCode: 6,
    officeName: "Deputado Federal",
    round: 1,
    candidatura: {
      sqCandidato: "900001",
      nomeCompleto: "CANDIDATA SINTETICA",
      nomeUrna: "SINTETICA",
      partido: "PT",
      numero: "1313",
      situacaoCandidatura: "APTO",
      resultado: "ELEITO",
    },
    votosNoEstado: 1000,
    posicaoNoEstado: 1,
    candidaturasNoPleito: 20,
    municipiosComVoto: 1,
    concentracaoPercentual: { top5: 80, top10: 95, top20: 100 },
    votosSemLocalDeVotacao: 0,
    temRecorteSubmunicipal: false,
    municipios: { "5200001": municipio("Cidade Única", 1000) },
    locais: null,
    bairros: null,
    ...overrides,
  };
}

function dataset(contests: CandidateContest[]): CandidateDataset {
  return {
    metadata: {
      schemaVersion: 1,
      state: "GO",
      slug: "sintetica",
      pleitos: contests.length,
      anos: [...new Set(contests.map((c) => c.electionYear))],
      cargos: [...new Set(contests.map((c) => c.officeName))],
    },
    contests,
  };
}

const carreira = dataset([
  contest("2022-6-1", 2022, { votosNoEstado: 120_000, municipiosComVoto: 3 }),
  contest("2016-13-1", 2016, {
    officeCode: 13,
    officeName: "Vereador",
    votosNoEstado: 8_000,
  }),
  contest("2024-11-1", 2024, {
    officeCode: 11,
    officeName: "Prefeito",
    votosNoEstado: 66_000,
    municipios: { "5208707": municipio("Goiânia", 66_000) },
  }),
  contest("2020-11-2", 2020, {
    officeCode: 11,
    officeName: "Prefeito",
    round: 2,
    votosNoEstado: 90_000,
    municipios: { "5208707": municipio("Goiânia", 90_000) },
  }),
  contest("2020-11-1", 2020, {
    officeCode: 11,
    officeName: "Prefeito",
    votosNoEstado: 55_000,
    municipios: { "5208707": municipio("Goiânia", 55_000) },
  }),
  contest("2014-6-1", 2014, { votosNoEstado: 70_000 }),
]);

test("classifica cargo municipal pelo código do TSE (11 e 13)", () => {
  assert.equal(isMunicipalContest({ officeCode: 11 }), true);
  assert.equal(isMunicipalContest({ officeCode: 13 }), true);
  assert.equal(isMunicipalContest({ officeCode: 6 }), false);
  assert.equal(isMunicipalContest({ officeCode: 7 }), false);
});

test("agrupa a trajetória em municipais × federais/estaduais, derivado do dado", () => {
  const groups = groupContests(carreira);
  assert.deepEqual(
    groups.municipais.map((c) => c.id),
    ["2024-11-1", "2020-11-1", "2020-11-2", "2016-13-1"],
  );
  assert.deepEqual(
    groups.federaisEstaduais.map((c) => c.id),
    ["2022-6-1", "2014-6-1"],
  );
  assert.equal(
    groups.municipais.length + groups.federaisEstaduais.length,
    carreira.contests.length,
  );
});

test("melhor votação da carreira é o maior voto num único pleito", () => {
  const best = buildCareerBest(carreira);
  assert.equal(best?.contestId, "2022-6-1");
  assert.equal(best?.votos, 120_000);
  assert.equal(buildCareerBest(dataset([])), null);
});

test("crescimento municipal exige mesmo cargo e mesmo turno", () => {
  const growth = buildMunicipalGrowth(carreira);
  assert.equal(growth?.anteriorId, "2020-11-1");
  assert.equal(growth?.recenteId, "2024-11-1");
  assert.equal(growth?.variacaoPct, 20);
});

test("sem par municipal comparável o crescimento é null, não um número inventado", () => {
  const soCargosDiferentes = dataset([
    contest("2016-13-1", 2016, { officeCode: 13, officeName: "Vereador" }),
    contest("2020-11-1", 2020, { officeCode: 11, officeName: "Prefeito" }),
  ]);
  assert.equal(buildMunicipalGrowth(soCargosDiferentes), null);
  const soFederais = dataset([
    contest("2018-6-1", 2018),
    contest("2022-6-1", 2022),
  ]);
  assert.equal(buildMunicipalGrowth(soFederais), null);
});

test("visão geral: municípios alcançados é união (contagem), campanhas fundem turnos", () => {
  const overview = buildCareerOverview(carreira);
  assert.equal(overview.municipiosAlcancados, 2);
  assert.equal(overview.campanhas, 5);
  assert.equal(overview.best?.votos, 120_000);
  assert.equal(overview.growth?.variacaoPct, 20);
});

test("% dos válidos no estado só existe para cargo estadual/federal", () => {
  const estadual = contest("2022-6-1", 2022, {
    votosNoEstado: 30_000,
    municipios: {
      "5200001": municipio("A", 20_000, { validos: 200_000 }),
      "5200002": municipio("B", 10_000, { validos: 100_000 }),
    },
  });
  assert.equal(pctValidosNoEstado(estadual), 10);
  const municipal = contest("2024-11-1", 2024, {
    officeCode: 11,
    officeName: "Prefeito",
  });
  assert.equal(pctValidosNoEstado(municipal), null);
  const semValidos = contest("2022-6-1", 2022, {
    municipios: { "5200001": municipio("A", 100, { validos: 0 }) },
  });
  assert.equal(pctValidosNoEstado(semValidos), null);
});

test("pearson: reta perfeita dá r = 1 (e r = -1 na descendente)", () => {
  const subida = [1, 2, 3, 4].map((x) => ({ x, y: 3 * x + 2 }));
  assert.ok(Math.abs((pearson(subida) ?? 0) - 1) < 1e-12);
  const descida = [1, 2, 3, 4].map((x) => ({ x, y: 10 - 2 * x }));
  assert.ok(Math.abs((pearson(descida) ?? 0) + 1) < 1e-12);
});

test("pearson: nuvem simétrica dá r = 0 e caso conferido à mão dá 0,5", () => {
  const nuvem = [
    { x: 1, y: 1 },
    { x: 1, y: -1 },
    { x: -1, y: 1 },
    { x: -1, y: -1 },
  ];
  assert.equal(pearson(nuvem), 0);
  const mao = [
    { x: 1, y: 1 },
    { x: 2, y: 3 },
    { x: 3, y: 2 },
  ];
  assert.ok(Math.abs((pearson(mao) ?? 0) - 0.5) < 1e-12);
});

test("pearson: sem variância ou com menos de 2 pontos não há coeficiente", () => {
  assert.equal(pearson([]), null);
  assert.equal(pearson([{ x: 1, y: 1 }]), null);
  assert.equal(
    pearson([
      { x: 5, y: 1 },
      { x: 5, y: 9 },
    ]),
    null,
  );
  assert.equal(
    pearson([
      { x: 1, y: 4 },
      { x: 8, y: 4 },
    ]),
    null,
  );
});

function indicadorSource(): StatsIndicatorSource {
  const municipalities: StatsIndicatorSource["electorate"]["municipalities"] = {};
  const literacy: StatsIndicatorSource["literacy"]["municipalities"] = {};
  for (let i = 1; i <= 12; i += 1) {
    const ibge = `52000${String(i).padStart(2, "0")}`;
    municipalities[ibge] = {
      name: `Cidade ${String(i).padStart(2, "0")}`,
      electorate: 1000,
      gender: { female: 400 + i * 10, male: 600 - i * 10, notInformed: 0 },
    };
    if (i <= 6) {
      literacy[ibge] = {
        literate15Plus: 800 + i,
        population15Plus: 1000,
        literacyRate: (800 + i) / 10,
      };
    }
  }
  return {
    electorate: { metadata: {}, municipalities },
    age: { metadata: { status: "pendente" }, municipalities: {} },
    literacy: { metadata: {}, municipalities: literacy },
  };
}

function contestParaScatter(): CandidateContest {
  const municipios: Record<string, CandidateMunicipio> = {};
  for (let i = 1; i <= 12; i += 1) {
    const ibge = `52000${String(i).padStart(2, "0")}`;
    municipios[ibge] = municipio(`Cidade ${String(i).padStart(2, "0")}`, i * 100, {
      percentualValidos: i,
    });
  }
  municipios["5209999"] = municipio("Sem Válidos", 50, {
    validos: 0,
    percentualValidos: null,
  });
  municipios["5208888"] = municipio("Sem Indicador", 70, {
    percentualValidos: 3,
  });
  return contest("2022-6-1", 2022, { municipios });
}

test("scatter: município sem indicador ou sem denominador fica FORA e é contado", () => {
  const profiles = buildStatsProfiles(indicadorSource());
  assert.notEqual(profiles, null);
  const model = buildScatter(contestParaScatter(), "female", profiles);
  assert.equal(model.points.length, 12);
  assert.equal(model.semIndicador, 1);
  assert.equal(model.semPercentual, 1);
  const primeira = model.points.find((p) => p.ibgeCode === "5200001");
  assert.equal(primeira?.indicadorValor, 41);
  assert.equal(primeira?.x, 41);
  assert.equal(primeira?.y, 1);
  assert.ok(Math.abs((model.pearson ?? 0) - 1) < 1e-12);
  assert.equal(model.amostraInsuficiente, false);
});

test("scatter: cobertura parcial do Censo derruba só os municípios sem dado", () => {
  const profiles = buildStatsProfiles(indicadorSource());
  const model = buildScatter(contestParaScatter(), "literacyRate15Plus", profiles);
  assert.equal(model.points.length, 6);
  assert.equal(model.semIndicador, 7);
  assert.equal(model.semPercentual, 1);
  assert.equal(model.amostraInsuficiente, true);
  assert.equal(model.pearson, null);
  assert.ok(PEARSON_MIN_N === 10);
});

test("scatter: eleitorado usa escala log10 no eixo e no coeficiente", () => {
  const source = indicadorSource();
  source.electorate.municipalities["5200001"].electorate = 100_000;
  const profiles = buildStatsProfiles(source);
  const model = buildScatter(contestParaScatter(), "electorate", profiles);
  const grande = model.points.find((p) => p.ibgeCode === "5200001");
  assert.equal(grande?.indicadorValor, 100_000);
  assert.equal(grande?.x, 5);
  const comum = model.points.find((p) => p.ibgeCode === "5200002");
  assert.equal(comum?.x, 3);
});

test("scatter: índice de indicadores pendente zera o gráfico sem quebrar", () => {
  const pendente = buildStatsProfiles({
    electorate: { metadata: { status: "pendente" }, municipalities: {} },
    age: { metadata: { status: "pendente" }, municipalities: {} },
    literacy: { metadata: { status: "pendente" }, municipalities: {} },
  });
  assert.equal(pendente, null);
  const model = buildScatter(contestParaScatter(), "female", pendente);
  assert.equal(model.points.length, 0);
  assert.equal(model.semIndicador, 13);
  assert.equal(model.semPercentual, 1);
  assert.equal(model.pearson, null);
  assert.equal(model.amostraInsuficiente, true);
});

test("perfil ignora município com eleitorado zerado (não vira denominador)", () => {
  const source = indicadorSource();
  source.electorate.municipalities["5200099"] = {
    name: "Zerada",
    electorate: 0,
    gender: { female: 0, male: 0, notInformed: 0 },
  };
  const profiles = buildStatsProfiles(source);
  assert.equal(profiles?.["5200099"], undefined);
  assert.notEqual(profiles?.["5200001"], undefined);
});

test("indicadores oferecidos: os 5 combinados, com log só no eleitorado", () => {
  assert.deepEqual(
    STATS_INDICATORS.map((i) => i.id),
    ["female", "literacyRate15Plus", "share60Plus", "electoralPenetration", "electorate"],
  );
  for (const indicator of STATS_INDICATORS) {
    assert.equal(indicator.logScale, indicator.id === "electorate");
    assert.ok(indicator.label.length > 0);
  }
});

test("CSV da trajetória: uma linha por pleito, cronológico, SEM linha de total", () => {
  const csv = createTrajectoryCsv(carreira);
  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 1 + carreira.contests.length);
  assert.ok(lines[1].includes("2014"));
  assert.ok(lines[lines.length - 1].includes("2024"));
  assert.ok(!csv.toLowerCase().includes("total"));
});

test("CSV do scatter: só os pontos plotados, decimais com vírgula", () => {
  const profiles = buildStatsProfiles(indicadorSource());
  const model = buildScatter(contestParaScatter(), "female", profiles);
  const csv = createScatterCsv(model);
  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 1 + model.points.length);
  assert.ok(lines[0].includes("Mulheres no cadastro"));
  assert.ok(!csv.includes("Sem Válidos"));
  assert.ok(!csv.includes("Sem Indicador"));
  assert.equal(
    getScatterCsvFilename(contestParaScatter(), "female"),
    "estatisticas-2022-6-1-female.csv",
  );
});

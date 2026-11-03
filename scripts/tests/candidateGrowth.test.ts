/**
 * Protege o escopo municipal, a visão "Geral" de crescimento e os destaques por
 * município da candidata. Payloads sintéticos inline: nenhum teste é pulado.
 *
 * - Ausência nunca vira zero: bairro ausente num pleito é null e não gera variação
 *   (não é "caiu 100%"); no CSV a célula fica vazia, nunca "0" que a planilha somaria.
 * - Voto de eleições diferentes nunca é somado: recortes são ordenados pelo pleito mais
 *   recente, não pela soma dos anos; destaques trazem a eleição mais recente de cada
 *   universo (municipal e legislativo), sem virar um total só.
 * - Variação entre cargos diferentes é calculada mas sai marcada comparavel: false.
 * - Pleito de prefeita é lido na régua da cidade (colocação entre os da cidade, não do
 *   estado); com mais de uma cidade, não escolhe uma em silêncio.
 * - Derrota não vira etiqueta na vitrine (resultadoLabel vazio), mas o resultado cru é
 *   preservado e traduzível para CSV e consulta.
 */
import assert from "node:assert/strict";
import test from "node:test";
import type {
  CandidateContest,
  CandidateDataset,
  CandidateMunicipio,
} from "../../src/types/candidate/index.ts";
import {
  buildGrowthModel,
  createGrowthCsv,
  getMunicipalScope,
  getMunicipioDestaques,
} from "../../src/utils/candidateStats/index.ts";
import { flexionar } from "../../src/config/campanha.ts";

const GOIANIA = "5208707";
const ANAPOLIS = "5201108";

function municipio(
  nome: string,
  votos: number,
  extras: Partial<CandidateMunicipio> = {},
): CandidateMunicipio {
  return {
    nome,
    votos,
    validos: extras.validos ?? votos * 10,
    percentualValidos: extras.percentualValidos ?? 10,
    votosDoPartido: extras.votosDoPartido ?? null,
    percentualDoPartido: extras.percentualDoPartido ?? null,
    posicaoNoMunicipio: extras.posicaoNoMunicipio ?? 3,
    candidaturasComVoto: extras.candidaturasComVoto ?? 12,
  };
}

function pleito(
  id: string,
  electionYear: number,
  officeCode: number,
  officeName: string,
  votosNoEstado: number,
  municipios: Record<string, CandidateMunicipio>,
  bairros: CandidateContest["bairros"] = null,
): CandidateContest {
  return {
    id,
    electionYear,
    officeCode,
    officeName,
    round: 1,
    candidatura: {
      sqCandidato: `SQ-${id}`,
      nomeCompleto: "ADRIANA SAUTHIER ACCORSI",
      nomeUrna: "ADRIANA ACCORSI",
      partido: "PT",
      numero: "13",
      situacaoCandidatura: "APTO",
      resultado: "NAO ELEITO",
    },
    votosNoEstado,
    posicaoNoEstado: 3,
    candidaturasNoPleito: 627,
    municipiosComVoto: Object.keys(municipios).length,
    concentracaoPercentual: { top5: 100, top10: 100, top20: 100 },
    votosSemLocalDeVotacao: 0,
    temRecorteSubmunicipal: bairros !== null,
    municipios,
    locais: null,
    bairros,
  };
}

function datasetMunicipal(): CandidateDataset {
  return {
    metadata: {
      schemaVersion: 1,
      state: "GO",
      slug: "adriana-accorsi",
      pleitos: 3,
      anos: [2016, 2020, 2024],
      cargos: ["Prefeito"],
    },
    contests: [
      pleito("2016-11-1", 2016, 11, "Prefeito", 46103, {
        [GOIANIA]: municipio("Goiânia", 46103, { posicaoNoMunicipio: 8 }),
      }, {
        [GOIANIA]: { "setor central": 4000, "setor bueno": 3000 },
      }),
      pleito("2020-11-1", 2020, 11, "Prefeito", 80715, {
        [GOIANIA]: municipio("Goiânia", 80715, { posicaoNoMunicipio: 5 }),
      }, {
        [GOIANIA]: { "setor central": 6000 },
      }),
      pleito("2024-11-1", 2024, 11, "Prefeito", 168145, {
        [GOIANIA]: municipio("Goiânia", 168145, { posicaoNoMunicipio: 3 }),
      }, {
        [GOIANIA]: { "setor central": 9000, "setor bueno": 7500 },
      }),
    ],
  };
}

function datasetFederal(): CandidateDataset {
  return {
    metadata: {
      schemaVersion: 1,
      state: "GO",
      slug: "adriana-accorsi",
      pleitos: 2,
      anos: [2018, 2022],
      cargos: ["Deputado Estadual", "Deputado Federal"],
    },
    contests: [
      pleito("2018-7-1", 2018, 7, "Deputado Estadual", 39283, {
        [GOIANIA]: municipio("Goiânia", 30000),
        [ANAPOLIS]: municipio("Anápolis", 9283),
      }),
      pleito("2022-6-1", 2022, 6, "Deputado Federal", 96714, {
        [GOIANIA]: municipio("Goiânia", 70000),
        [ANAPOLIS]: municipio("Anápolis", 26714),
      }),
    ],
  };
}

test("pleito de prefeita é lido na régua da cidade, não do estado", () => {
  const contest = datasetMunicipal().contests[2];
  const escopo = getMunicipalScope(contest);
  assert.ok(escopo);
  assert.equal(escopo.nome, "Goiânia");
  assert.equal(escopo.votos, 168145);
  assert.equal(escopo.posicaoNoMunicipio, 3);
  assert.equal(escopo.candidaturasComVoto, 12);
});

test("cargo estadual não tem escopo municipal", () => {
  assert.equal(getMunicipalScope(datasetFederal().contests[0]), null);
});

test("pleito municipal com mais de uma cidade não escolhe uma em silêncio", () => {
  const contest = pleito("2024-11-1", 2024, 11, "Prefeito", 100, {
    [GOIANIA]: municipio("Goiânia", 60),
    [ANAPOLIS]: municipio("Anápolis", 40),
  });
  assert.equal(getMunicipalScope(contest), null);
});

test("série total encadeia as três eleições com a variação de cada passo", () => {
  const model = buildGrowthModel(datasetMunicipal(), "municipais");
  assert.ok(model);
  assert.equal(model.series.length, 1);

  const total = model.series[0];
  assert.equal(total.label, "Total em Goiânia");
  assert.deepEqual(
    total.points.map((ponto) => ponto.votos),
    [46103, 80715, 168145],
  );
  assert.equal(total.arrows.length, 2);
  assert.equal(total.arrows[0].variacaoPct, 75.1);
  assert.equal(total.arrows[1].variacaoPct, 108.3);
  assert.equal(total.arrows[0].comparavel, true);
  assert.equal(total.variacaoTotalPct, 264.7);
  assert.equal(total.variacaoTotalComparavel, true);
});

test("bairro ausente num pleito fica null e não vira queda de 100%", () => {
  const model = buildGrowthModel(datasetMunicipal(), "municipais", [
    "bairro:setor bueno",
  ]);
  assert.ok(model);
  const bueno = model.series[1];
  assert.equal(bueno.label, "setor bueno");
  assert.deepEqual(
    bueno.points.map((ponto) => ponto.votos),
    [3000, null, 7500],
  );
  assert.equal(bueno.arrows[0].variacaoPct, null);
  assert.equal(bueno.arrows[1].variacaoPct, null);
  assert.equal(bueno.variacaoTotalPct, 150);
});

test("variação entre cargos diferentes sai marcada como não comparável", () => {
  const model = buildGrowthModel(datasetFederal(), "federaisEstaduais");
  assert.ok(model);
  assert.equal(model.temCargosDiferentes, true);
  const total = model.series[0];
  assert.equal(total.arrows.length, 1);
  assert.equal(total.arrows[0].variacaoPct, 146.2);
  assert.equal(total.arrows[0].comparavel, false);
  assert.equal(total.variacaoTotalComparavel, false);
});

test("grupo municipal de cargo e turno iguais não marca nada", () => {
  const model = buildGrowthModel(datasetMunicipal(), "municipais");
  assert.ok(model);
  assert.equal(model.temCargosDiferentes, false);
});

test("municipal oferece bairros da cidade; federal oferece municípios", () => {
  const municipal = buildGrowthModel(datasetMunicipal(), "municipais");
  assert.ok(municipal);
  assert.equal(municipal.breakdownLabel, "Bairros de Goiânia");
  assert.deepEqual(
    municipal.options.map((opcao) => opcao.id),
    ["bairro:setor central", "bairro:setor bueno"],
  );

  const federal = buildGrowthModel(datasetFederal(), "federaisEstaduais");
  assert.ok(federal);
  assert.equal(federal.breakdownLabel, "Municípios");
  assert.deepEqual(
    federal.options.map((opcao) => opcao.label),
    ["Goiânia", "Anápolis"],
  );
});

test("ordenação dos recortes usa o pleito mais recente, nunca a soma dos anos", () => {
  const dataset: CandidateDataset = {
    metadata: {
      schemaVersion: 1,
      state: "GO",
      slug: "teste",
      pleitos: 3,
      anos: [2016, 2020, 2024],
      cargos: ["Prefeito"],
    },
    contests: [2016, 2020, 2024].map((ano, indice) =>
      pleito(
        `${ano}-11-1`,
        ano,
        11,
        "Prefeito",
        100,
        { [GOIANIA]: municipio("Goiânia", 100) },
        { [GOIANIA]: { a: 10, b: [1, 1, 25][indice] } },
      ),
    ),
  };
  const model = buildGrowthModel(dataset, "municipais");
  assert.ok(model);
  assert.deepEqual(
    model.options.map((opcao) => opcao.id),
    ["bairro:b", "bairro:a"],
  );
});

test("recorte inexistente é ignorado em vez de virar série vazia", () => {
  const model = buildGrowthModel(datasetMunicipal(), "municipais", [
    "bairro:nao existe",
  ]);
  assert.ok(model);
  assert.equal(model.series.length, 1);
});

test("grupo com um pleito só não tem crescimento para mostrar", () => {
  const dataset = datasetMunicipal();
  dataset.contests = [dataset.contests[0]];
  assert.equal(buildGrowthModel(dataset, "municipais"), null);
});

test("CSV deixa a célula vazia onde não houve apuração", () => {
  const model = buildGrowthModel(datasetMunicipal(), "municipais", [
    "bairro:setor bueno",
  ]);
  assert.ok(model);
  const linhas = createGrowthCsv(model).trim().split("\n");
  const bueno2020 = linhas.find(
    (linha) => linha.includes("setor bueno") && linha.includes("2020"),
  );
  assert.ok(bueno2020);
  assert.equal(bueno2020.includes(';"0";'), false);
  assert.ok(bueno2020.endsWith(';"";"";""'));

  const total2020 = linhas.find(
    (linha) => linha.includes("Total em Goiânia") && linha.includes("2020"),
  );
  assert.ok(total2020);
  assert.ok(total2020.endsWith(';"75,1";"sim"'));
});

test("derrota não vira etiqueta na tela, vitória continua aparecendo", async () => {
  const { formatResultado, formatResultadoVitrine, formatResultadoVitrineShort } =
    await import("../../src/utils/candidate.ts");

  assert.equal(formatResultado("NAO ELEITO"), flexionar("Não eleita", "Não eleito"));
  assert.equal(formatResultadoVitrine("NAO ELEITO"), "");
  assert.equal(formatResultadoVitrine("NÃO ELEITO"), "");
  assert.equal(formatResultadoVitrineShort("NÃO ELEITA"), "");
  assert.equal(formatResultadoVitrine(""), "");
  assert.equal(formatResultadoVitrine("ELEITO POR QP"), flexionar("Eleita por QP", "Eleito por QP"));
  assert.equal(formatResultadoVitrineShort("ELEITO POR QP"), flexionar("Eleita QP", "Eleito QP"));
  assert.equal(formatResultadoVitrine("2 TURNO"), "Foi ao 2º turno");
  assert.equal(formatResultadoVitrine("SUPLENTE"), "Suplente");
});

test("trajetória entrega rótulo de vitrine, mas guarda o resultado cru", async () => {
  const { buildTrajectory } = await import("../../src/utils/candidate.ts");
  const pontos = buildTrajectory(datasetMunicipal());
  for (const ponto of pontos) {
    assert.equal(ponto.resultado, "NAO ELEITO");
    assert.equal(ponto.resultadoLabel, "");
    assert.equal(ponto.resultadoShort, "");
  }
});

function datasetCompleto(): CandidateDataset {
  return {
    metadata: {
      schemaVersion: 1,
      state: "GO",
      slug: "adriana-accorsi",
      pleitos: 5,
      anos: [2016, 2018, 2020, 2022, 2024],
      cargos: ["Prefeito", "Deputado Estadual", "Deputado Federal"],
    },
    contests: [
      ...datasetMunicipal().contests,
      ...datasetFederal().contests,
    ],
  };
}

test("Goiânia mostra os dois universos: a última de prefeita e a última legislativa", () => {
  const destaques = getMunicipioDestaques(datasetCompleto(), GOIANIA);
  assert.equal(destaques.length, 2);

  assert.equal(destaques[0].electionYear, 2024);
  assert.equal(destaques[0].officeName, "Prefeito");
  assert.equal(destaques[0].municipal, true);
  assert.equal(destaques[0].votos, 168145);

  assert.equal(destaques[1].electionYear, 2022);
  assert.equal(destaques[1].officeName, "Deputado Federal");
  assert.equal(destaques[1].municipal, false);
  assert.equal(destaques[1].votos, 70000);

  const soma = destaques.reduce((total, item) => total + item.votos, 0);
  assert.notEqual(soma, destaques[0].votos);
});

test("município comum traz só a última legislativa, sem inventar pleito municipal", () => {
  const destaques = getMunicipioDestaques(datasetCompleto(), ANAPOLIS);
  assert.equal(destaques.length, 1);
  assert.equal(destaques[0].municipal, false);
  assert.equal(destaques[0].electionYear, 2022);
  assert.equal(destaques[0].votos, 26714);
});

test("município sem voto apurado dela não vira cartão de zero", () => {
  assert.deepEqual(getMunicipioDestaques(datasetCompleto(), "5200050"), []);
});

test("universo mais antigo não substitui o mais recente do mesmo universo", () => {
  const destaques = getMunicipioDestaques(datasetCompleto(), GOIANIA);
  const anos = destaques.map((item) => item.electionYear);
  assert.equal(anos.includes(2016), false);
  assert.equal(anos.includes(2020), false);
  assert.equal(anos.includes(2018), false);
});

test("trajetória pendente não produz destaque nenhum", () => {
  const vazio: CandidateDataset = {
    metadata: {
      schemaVersion: 1,
      state: "GO",
      slug: "adriana-accorsi",
      status: "pendente",
      pleitos: 0,
      anos: [],
      cargos: [],
    },
    contests: [],
  };
  assert.deepEqual(getMunicipioDestaques(vazio, GOIANIA), []);
});

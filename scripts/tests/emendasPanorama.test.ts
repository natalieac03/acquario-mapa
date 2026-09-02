import assert from "node:assert/strict";
import test from "node:test";
import type { CandidateMunicipio } from "../../src/types/candidate.ts";
import {
  FILTROS_VAZIOS,
  filtrosAtivosDetalhados,
  removerFiltro,
  rotuloDeValor,
  type ValorDeFaceta,
} from "../../src/utils/emendasBusca.ts";
import {
  type AnoDoPanorama,
  type EstadoDoFunil,
  type MunicipioDoPanorama,
  type Panorama,
  anosImaturos,
  caminhoDoDinheiro,
  contar,
  calcularConcentracao,
  cruzarComVotacao,
  destinouMuitoFoiMal,
  municipiosSemDesembolso,
  percentual,
} from "../../src/utils/emendasPanorama.ts";

/**
 * Regressões da guia da candidatura e dos filtros com contagem.
 *
 * O que se testa aqui são as decisões de MÉTODO — as que, erradas, fazem a
 * tela afirmar coisa que o dado não sustenta:
 *
 * - concentração é contagem sobre a lista ordenada, e ignora município sem
 *   valor (que não é "zero destinado", é ausência);
 * - "sem desembolso" distingue os dois motivos, porque a conversa com a
 *   prefeitura é diferente em cada um;
 * - taxa sem denominador é travessão, nunca 0%;
 * - o cruzamento com o voto deixa de fora quem não tem percentual apurado —
 *   ausência não entra na mediana como zero.
 */

function municipio(parcial: Partial<MunicipioDoPanorama> = {}): MunicipioDoPanorama {
  return {
    cod_municipio_ibge: "4316907",
    municipio_proponente: "SANTA MARIA",
    registros: 3,
    emendas: 2,
    anos: 2,
    primeiro_ano: 2018,
    ultimo_ano: 2022,
    valor_destinado: "300000.00",
    valor_desembolsado_uniao: "200000.00",
    destinado_municipal: "300000.00",
    desembolsado_municipal: "200000.00",
    registros_sem_convenio: 0,
    registros_sem_desembolso: 0,
    ...parcial,
  };
}

// ---------------------------------------------------------------------------
// Concentração territorial
// ---------------------------------------------------------------------------

test("concentração conta quantos municípios seguram metade do destinado", () => {
  // 100 + 50 + 25 + 25 = 200. Metade (100) cabe no primeiro; 80% (160) exige
  // dois (150) mais o terceiro (175).
  const resultado = calcularConcentracao([
    municipio({ cod_municipio_ibge: "1", valor_destinado: 100 }),
    municipio({ cod_municipio_ibge: "2", valor_destinado: 50 }),
    municipio({ cod_municipio_ibge: "3", valor_destinado: 25 }),
    municipio({ cod_municipio_ibge: "4", valor_destinado: 25 }),
  ]);

  assert.ok(resultado);
  assert.equal(resultado.municipios, 4);
  assert.equal(resultado.paraMetade, 1);
  assert.equal(resultado.para80, 3);
});

test("município sem valor destinado não entra no denominador", () => {
  // Ausência não é "zero destinado": contá-la infla o número de municípios e
  // faz a concentração parecer mais dispersa do que é.
  const resultado = calcularConcentracao([
    municipio({ cod_municipio_ibge: "1", valor_destinado: 100 }),
    municipio({ cod_municipio_ibge: "2", valor_destinado: null }),
    municipio({ cod_municipio_ibge: "3", valor_destinado: "" }),
  ]);

  assert.ok(resultado);
  assert.equal(resultado.municipios, 1);
});

test("sem destinado nenhum não há concentração a calcular", () => {
  assert.equal(calcularConcentracao([]), null);
  assert.equal(
    calcularConcentracao([municipio({ valor_destinado: null })]),
    null,
  );
});

// ---------------------------------------------------------------------------
// Municípios parados
// ---------------------------------------------------------------------------

test("municípios parados separam os dois motivos de ausência", () => {
  const parados = municipiosSemDesembolso([
    municipio({ cod_municipio_ibge: "1", valor_desembolsado_uniao: "10.00" }),
    municipio({
      cod_municipio_ibge: "2",
      valor_desembolsado_uniao: null,
      registros_sem_convenio: 2,
      registros_sem_desembolso: 0,
    }),
    municipio({
      cod_municipio_ibge: "3",
      valor_desembolsado_uniao: null,
      registros_sem_convenio: 0,
      registros_sem_desembolso: 1,
    }),
    municipio({
      cod_municipio_ibge: "4",
      valor_desembolsado_uniao: null,
      registros_sem_convenio: 1,
      registros_sem_desembolso: 1,
    }),
  ]);

  assert.deepEqual(
    parados.map((item) => [item.cod_municipio_ibge, item.motivo]),
    [
      ["2", "sem_convenio"],
      ["3", "sem_desembolso"],
      ["4", "misto"],
    ],
  );
});

test("desembolso zero de verdade não é município parado", () => {
  // Zero apurado e ausência de apuração são coisas diferentes. Só a segunda
  // entra na lista de telefonemas.
  const parados = municipiosSemDesembolso([
    municipio({ valor_desembolsado_uniao: 0 }),
  ]);

  assert.equal(parados.length, 0);
});

// ---------------------------------------------------------------------------
// Maturação da série
// ---------------------------------------------------------------------------

test("os anos mais recentes saem marcados como ainda maturando", () => {
  // Convênio leva anos para desembolsar: sem a marca, o gráfico vira uma
  // acusação contra os anos novos.
  const serie: AnoDoPanorama[] = [2019, 2020, 2021, 2022, 2023].map((ano) => ({
    ano_emenda: ano,
    registros: 1,
    emendas: 1,
    municipios: 1,
    valor_destinado: 1000,
    valor_desembolsado_uniao: null,
  }));

  assert.deepEqual([...anosImaturos(serie)].sort(), [2021, 2022, 2023]);
  // O corte é relativo à série, não a uma data cravada: recarregar o
  // warehouse no ano que vem não deixa a marca errada.
  assert.deepEqual([...anosImaturos(serie, 1)], [2023]);
});

test("contar flexiona o plural junto do número formatado", () => {
  // "1 registros" passou pelo QA visual: numa tela cuja moeda é a precisão,
  // o plural errado mina a confiança no número ao lado.
  assert.equal(contar(1, "registro", "registros"), "1 registro");
  assert.equal(contar(2, "emenda", "emendas"), "2 emendas");
  assert.equal(contar(18706, "registro", "registros"), "18.706 registros");
  assert.equal(contar(0, "emenda", "emendas"), "0 emendas");
});

// ---------------------------------------------------------------------------
// Percentual
// ---------------------------------------------------------------------------

test("taxa sem denominador é travessão, nunca 0%", () => {
  assert.equal(percentual(null), "—");
  assert.equal(percentual(undefined), "—");
  assert.match(percentual(0.677), /67,7%/);
  // Zero de verdade continua zero.
  assert.match(percentual(0), /0%/);
});

// ---------------------------------------------------------------------------
// Cruzamento com a votação
// ---------------------------------------------------------------------------

function voto(parcial: Partial<CandidateMunicipio> = {}): CandidateMunicipio {
  return {
    nome: "Município",
    votos: 100,
    validos: 1000,
    percentualValidos: 10,
    votosDoPartido: null,
    percentualDoPartido: null,
    posicaoNoMunicipio: 1,
    candidaturasComVoto: 10,
    ...parcial,
  };
}

test("cruzamento separa municípios com e sem emenda, pela mediana", () => {
  const cruzamento = cruzarComVotacao(
    [
      municipio({ cod_municipio_ibge: "1", valor_destinado: 500 }),
      municipio({ cod_municipio_ibge: "2", valor_destinado: 100 }),
    ],
    {
      "1": voto({ nome: "Com A", percentualValidos: 8 }),
      "2": voto({ nome: "Com B", percentualValidos: 12 }),
      "3": voto({ nome: "Sem A", percentualValidos: 2 }),
      "4": voto({ nome: "Sem B", percentualValidos: 4 }),
    },
    2022,
  );

  assert.equal(cruzamento.comEmenda.municipios, 2);
  assert.equal(cruzamento.comEmenda.medianaPercentual, 10);
  assert.equal(cruzamento.semEmenda.municipios, 2);
  assert.equal(cruzamento.semEmenda.medianaPercentual, 3);
  // Os pares saem ordenados pelo destinado, que é como a tela lê.
  assert.deepEqual(cruzamento.pares.map((item) => item.ibge), ["1", "2"]);
});

test("município sem percentual apurado fica fora da mediana", () => {
  // Ausência não entra como zero: um denominador não apurado puxaria a
  // mediana para baixo e inventaria um desempenho ruim.
  const cruzamento = cruzarComVotacao(
    [municipio({ cod_municipio_ibge: "1" })],
    {
      "1": voto({ percentualValidos: 10 }),
      "2": voto({ percentualValidos: null }),
      "3": voto({ percentualValidos: 4 }),
    },
    2022,
  );

  assert.equal(cruzamento.comEmenda.medianaPercentual, 10);
  // Só o "3" tem percentual entre os sem emenda; o "2" não conta.
  assert.equal(cruzamento.semEmenda.municipios, 2);
  assert.equal(cruzamento.semEmenda.medianaPercentual, 4);
});

test("destinou muito e foi mal usa a mediana dos municípios com emenda", () => {
  // O nome vem do warehouse (`municipio_proponente`), não do snapshot
  // eleitoral: é o mesmo nome que os outros blocos da guia mostram, e trocar
  // a fonte só neste bloco faria "TRES PASSOS" virar "Três Passos" no meio
  // de uma lista que usa a outra grafia.
  const cruzamento = cruzarComVotacao(
    [
      municipio({
        cod_municipio_ibge: "1",
        municipio_proponente: "GRANDE E FRACO",
        valor_destinado: 900,
      }),
      municipio({
        cod_municipio_ibge: "2",
        municipio_proponente: "MEDIO",
        valor_destinado: 500,
      }),
      municipio({
        cod_municipio_ibge: "3",
        municipio_proponente: "PEQUENO E FORTE",
        valor_destinado: 100,
      }),
    ],
    {
      "1": voto({ nome: "Grande e fraco", percentualValidos: 1 }),
      "2": voto({ nome: "Médio", percentualValidos: 10 }),
      "3": voto({ nome: "Pequeno e forte", percentualValidos: 30 }),
    },
    2022,
  );

  const descompasso = destinouMuitoFoiMal(cruzamento);

  assert.deepEqual(descompasso.map((item) => item.nome), ["GRANDE E FRACO"]);
});

// ---------------------------------------------------------------------------
// Filtros ativos
// ---------------------------------------------------------------------------

test("a janela temporal não conta como filtro ativo", () => {
  // Ela sempre tem valor: listá-la faria a tela nascer com uma ficha que não
  // dá para remover.
  assert.deepEqual(filtrosAtivosDetalhados({ ...FILTROS_VAZIOS, anoMin: 2023 }), []);
});

test("cada filtro ativo vira uma ficha com eixo e valor em português", () => {
  const fichas = filtrosAtivosDetalhados({
    ...FILTROS_VAZIOS,
    desembolso: "sem_convenio",
    abrangencia: "sede_municipal",
    partido: "PT",
  });

  assert.deepEqual(
    fichas.map((item) => [item.rotuloEixo, item.rotuloValor]),
    [
      ["Desembolso", "Sem convênio"],
      ["Abrangência", "Entidade sediada no município"],
      ["Partido", "PT"],
    ],
  );
});

test("faixa de valor é UMA ficha, e remover zera as duas pontas", () => {
  const faixas: ValorDeFaceta[] = [
    {
      valor: "500k-1mi",
      rotulo: "R$ 500 mil a 1 milhão",
      valor_min: 500000,
      valor_max: 999999.99,
      registros: 906,
      emendas: 800,
      valor_destinado: null,
    },
  ];
  const fichas = filtrosAtivosDetalhados(
    { ...FILTROS_VAZIOS, valorMin: 500000, valorMax: 999999.99 },
    faixas,
  );

  assert.equal(fichas.length, 1);
  assert.equal(fichas[0].rotuloValor, "R$ 500 mil a 1 milhão");
  // Remover metade deixaria um "a partir de R$ 500 mil" que ninguém pediu.
  assert.deepEqual(removerFiltro("valor"), { valorMin: null, valorMax: null });
});

test("faixa fora dos presets ainda vira ficha legível", () => {
  const fichas = filtrosAtivosDetalhados({
    ...FILTROS_VAZIOS,
    valorMin: 250000,
    valorMax: null,
  });

  assert.equal(fichas.length, 1);
  assert.match(fichas[0].rotuloValor, /250\.000,00/);
  assert.match(fichas[0].rotuloValor, /ou mais/);
});

test("valores sem tradução caem no cru, e vazio vira 'Não informado'", () => {
  // Situação de convênio pode ser nula no cadastro (7 registros do Pimenta):
  // é um estado do dado, não uma linha a esconder.
  assert.equal(rotuloDeValor("situacao_convenio", ""), "Não informado");
  assert.equal(rotuloDeValor("situacao_convenio", "Em execução"), "Em execução");
  assert.equal(rotuloDeValor("desembolso", "com_desembolso"), "Com desembolso");
  assert.equal(
    rotuloDeValor("partido", "SEM PARTIDO ATRIBUIVEL"),
    "Sem partido atribuível",
  );
  // O rótulo que o motor mandou tem precedência (é o caso das faixas).
  assert.equal(rotuloDeValor("valor", "500k-1mi", "R$ 500 mil a 1 mi"), "R$ 500 mil a 1 mi");
});


// ---------------------------------------------------------------------------
// Caminho do dinheiro: destinado → virou convênio → desembolsado
// ---------------------------------------------------------------------------

function panoramaMinimo(
  funil: { estado_desembolso: EstadoDoFunil["estado_desembolso"]; valor_destinado: string }[],
  totais: { valor_destinado: string | null; valor_desembolsado_uniao: string | null },
): Panorama {
  return {
    parlamentar: { nome: null, slug: "x", tipo: null, partido: null },
    janela: { ano_min: 2018, ano_max: null, primeiro_ano: 2018, ultimo_ano: 2026 },
    totais: {
      registros: 0,
      emendas: 0,
      propostas: 0,
      municipios: 0,
      valor_destinado: totais.valor_destinado,
      valor_desembolsado_uniao: totais.valor_desembolsado_uniao,
      registros_rateio_estimado: 0,
    },
    funil: funil.map((item) => ({
      estado_desembolso: item.estado_desembolso,
      registros: 0,
      emendas: 0,
      municipios: 0,
      valor_destinado: item.valor_destinado,
      valor_desembolsado_uniao: null,
    })),
    taxas: {
      sobre_destinado_total: null,
      sobre_destinado_com_desembolso: null,
      destinado_com_desembolso: null,
      criterio_rateio: "",
    },
    por_ano: [],
    municipios: [],
    por_abrangencia: [],
  } as unknown as Panorama;
}

test("o caminho do dinheiro agrupa os estados com convênio e usa um só denominador", () => {
  const panorama = panoramaMinimo(
    [
      { estado_desembolso: "sem_convenio", valor_destinado: "200.00" },
      { estado_desembolso: "sem_desembolso", valor_destinado: "300.00" },
      { estado_desembolso: "com_desembolso", valor_destinado: "500.00" },
    ],
    { valor_destinado: "1000.00", valor_desembolsado_uniao: "400.00" },
  );
  const etapas = caminhoDoDinheiro(panorama);
  assert.deepEqual(
    etapas.map((etapa) => etapa.chave),
    ["destinado", "com_convenio", "desembolsado"],
  );
  // "Virou convênio" é sem_desembolso + com_desembolso — 300 + 500.
  assert.equal(etapas[1].valor, 800);
  assert.equal(etapas[2].valor, 400);
  // As três fatias dividem pelo MESMO destinado; comparar barras com
  // denominadores diferentes é o erro que este teste existe para travar.
  assert.deepEqual(
    etapas.map((etapa) => etapa.fatia),
    [1, 0.8, 0.4],
  );
});

test("sem destinado no recorte, o caminho não inventa 0% — a fatia é ausência", () => {
  const panorama = panoramaMinimo([], {
    valor_destinado: null,
    valor_desembolsado_uniao: null,
  });
  const etapas = caminhoDoDinheiro(panorama);
  assert.deepEqual(
    etapas.map((etapa) => etapa.fatia),
    [null, null, null],
  );
  assert.equal(etapas[0].valor, null);
  // Sem nenhum estado no funil, "virou convênio" também é ausência, não zero:
  // zero afirmaria que nada virou convênio, e o que há é recorte sem dado.
  assert.equal(etapas[1].valor, null);
  assert.deepEqual(
    etapas.map((etapa) => percentual(etapa.fatia)),
    ["—", "—", "—"],
  );
});

test("o caminho nunca fica com uma etapa maior que a anterior por acidente de agrupamento", () => {
  const panorama = panoramaMinimo(
    [
      { estado_desembolso: "sem_convenio", valor_destinado: "0.00" },
      { estado_desembolso: "sem_desembolso", valor_destinado: "0.00" },
      { estado_desembolso: "com_desembolso", valor_destinado: "1000.00" },
    ],
    { valor_destinado: "1000.00", valor_desembolsado_uniao: "980.00" },
  );
  const [destinado, comConvenio, desembolsado] = caminhoDoDinheiro(panorama);
  assert.equal(destinado.valor, 1000);
  assert.equal(comConvenio.valor, 1000);
  assert.equal(desembolsado.valor, 980);
  assert.ok((comConvenio.fatia ?? 0) <= (destinado.fatia ?? 0));
  assert.ok((desembolsado.fatia ?? 0) <= (comConvenio.fatia ?? 0));
});

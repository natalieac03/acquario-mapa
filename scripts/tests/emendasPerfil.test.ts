import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  EXPLICACAO_DESEMBOLSO_ATRIBUIDO,
  type LinhaProposta,
  PALAVRAS_PROIBIDAS_NA_CONCLUSAO,
  type RespostaComparacao,
  type RespostaConsolidado,
  type ResumoParlamentar,
  conclusaoDaComparacao,
  conclusaoDoPerfil,
  csvDasPropostas,
  fraseDaSelecao,
  moedaLonga,
  montarQueryRecorte,
  ordenarMunicipios,
  resumoDaSelecao,
  rotaDoPerfil,
  slugDaRota,
  slugValido,
} from "../../src/utils/emendasPerfil.ts";

/**
 * Regressões da análise por parlamentar — as decisões que, erradas, fariam a
 * tela afirmar o que o dado não sustenta:
 *
 * - nenhum nome, número ou partido fixado nos componentes do perfil;
 * - a comparação manda o MESMO recorte para os dois lados;
 * - a conclusão automática é neutra e trata ausência como ausência;
 * - a rota dinâmica aceita qualquer slug válido e rejeita o resto.
 */

const RAIZ = path.resolve(import.meta.dirname, "../../src");
const ARQUIVOS_DO_PERFIL = [
  "components/emendas/PerfilParlamentar.tsx",
  "components/emendas/SeletorParlamentar.tsx",
  "components/emendas/ComparacaoParlamentares.tsx",
  "components/emendas/ComparacaoSelecionados.tsx",
  "components/emendas/BarraDeResumo.tsx",
  "components/emendas/GraficoEvolucao.tsx",
  "hooks/useEmendasPerfil.ts",
  "hooks/useRotaEmendas.ts",
  "utils/emendasPerfil.ts",
];

function resumo(parcial: Partial<ResumoParlamentar> & { totais?: Partial<ResumoParlamentar["totais"]> | null } = {}): ResumoParlamentar {
  const totais: ResumoParlamentar["totais"] =
    parcial.totais === null
      ? null
      : {
          parlamentar_slug: "fulana-de-tal",
          nome_parlamentar: "FULANA DE TAL",
          tipo_parlamentar: "INDIVIDUAL",
          partido: "XYZ",
          origem_do_partido: "automatico",
          uf_proponente: "RS",
          registros: 10,
          emendas: 5,
          propostas: 10,
          municipios: 8,
          municipios_com_registro: 9,
          valor_cadastrado: "1000.00",
          valor_assinado: "1200.00",
          valor_base: "1200.00",
          desembolso_atribuido: "600.00",
          registros_zero_confirmado: 0,
          registros_cadastrado_invalido: 0,
          registros_rateio_estimado: 0,
          registros_sem_convenio: 1,
          registros_sem_desembolso: 2,
          primeiro_ano: 2018,
          ultimo_ano: 2024,
          percentual_execucao: 0.5,
          ...(parcial.totais ?? {}),
        };
  return {
    parlamentar: {
      slug: "fulana-de-tal",
      nome: "FULANA DE TAL",
      tipo: "INDIVIDUAL",
      partido: "XYZ",
      origem_do_partido: "automatico",
      uf: "RS",
      primeiro_ano_no_banco: 2010,
      ultimo_ano_no_banco: 2026,
      registros_no_banco: 40,
    },
    sem_dados_no_periodo: totais === null,
    totais,
    posicoes: { geral: { posicao: 3, total: 100, ordenar: "valor" }, individuais: null },
    medias: {
      parlamentares: 100,
      valor_cadastrado: "900.00",
      valor_assinado: "1000.00",
      valor_base: "1000.00",
      mediana_valor_base: "500.00",
      desembolso_atribuido: "700.00",
      percentual_execucao: 0.7,
      mediana_percentual_execucao: 0.75,
      propostas: 7,
      municipios: 5,
    },
    criterios: {
      ano_min: 2018,
      ano_max: null,
      uf: null,
      tipo_autoria: "todos",
      metrica: "assinado",
      coluna_da_metrica: "valor_emenda_assinada",
      regra_execucao: "x",
      criterio_rateio: "y",
    },
    fonte: { sistema: "Transferegov/SICONV", run_id: "r", construido_em: null, data_carga: null },
    ...parcial,
    ...(parcial.totais !== undefined ? {} : {}),
  } as ResumoParlamentar;
}

// ---------------------------------------------------------------------------
// Nada fixo no frontend
// ---------------------------------------------------------------------------

test("os componentes do perfil não importam a identidade da candidatura", () => {
  for (const arquivo of ARQUIVOS_DO_PERFIL) {
    const fonte = readFileSync(path.join(RAIZ, arquivo), "utf8");
    assert.ok(!/config\/(campanha|candidata)/.test(fonte), `${arquivo} importa a candidatura`);
    assert.ok(!/\bCANDIDATA\b|\bFLEXAO\b/.test(fonte), `${arquivo} usa CANDIDATA/FLEXAO`);
    assert.ok(!/data\/candidato/.test(fonte), `${arquivo} lê o snapshot da candidatura`);
  }
});

test("os componentes do perfil não fixam nomes de parlamentares, siglas de partido nem valores", () => {
  // Nomes e siglas vêm do warehouse; qualquer um deles em código é um vazamento
  // da instalação atual para uma interface que deve servir a qualquer slug.
  const nomes = /\b(PIMENTA|PAIM|HEINZE|BOHN GASS|CHERINI|HAMM|MARCON|PERONDI)\b/i;
  const siglas = /["'](PT|PP|PDT|MDB|PSB|PTB|PSDB|PSD|PL|PSOL|NOVO|REPUBLICANOS)["']/;
  const valores = /R\$\s?\d/;
  for (const arquivo of ARQUIVOS_DO_PERFIL) {
    const fonte = readFileSync(path.join(RAIZ, arquivo), "utf8");
    assert.ok(!nomes.test(fonte), `${arquivo} contém nome de parlamentar`);
    assert.ok(!siglas.test(fonte), `${arquivo} contém sigla de partido fixa`);
    assert.ok(!valores.test(fonte), `${arquivo} contém valor em reais fixo`);
  }
});

test("os componentes do perfil não fixam slugs de rota", () => {
  const rota = /\/emendas\/parlamentar\/[a-z]/;
  for (const arquivo of ARQUIVOS_DO_PERFIL) {
    const fonte = readFileSync(path.join(RAIZ, arquivo), "utf8");
    assert.ok(!rota.test(fonte), `${arquivo} fixa um slug na rota`);
  }
});

test("nenhum outro arquivo novo em components/emendas fixa a candidatura sem passar pela fachada", () => {
  const pasta = path.join(RAIZ, "components/emendas");
  for (const nome of readdirSync(pasta)) {
    if (!nome.endsWith(".tsx")) continue;
    const fonte = readFileSync(path.join(pasta, nome), "utf8");
    assert.ok(!/config\/candidata/.test(fonte), `${nome} importa candidata.ts direto`);
  }
});

// ---------------------------------------------------------------------------
// Recorte e rota
// ---------------------------------------------------------------------------

test("o mesmo recorte vira a mesma query para qualquer rota", () => {
  const recorte = { anoMin: 2018, anoMax: 2024, uf: "RS", tipoAutoria: "individual", metrica: "cadastrado" as const };
  const query = montarQueryRecorte(recorte);
  assert.equal(query, "ano_min=2018&ano_max=2024&uf=RS&tipo_autoria=individual&metrica=cadastrado");
  const comparacao = montarQueryRecorte(recorte, { a: "x", b: "y", ordenar: "execucao" });
  assert.ok(comparacao.startsWith(query));
  assert.ok(comparacao.includes("a=x&b=y&ordenar=execucao"));
  // Nulos somem em vez de virar "null" na URL.
  assert.equal(
    montarQueryRecorte({ anoMin: null, anoMax: null, uf: null, tipoAutoria: "todos", metrica: "assinado" }, { q: "" }),
    "tipo_autoria=todos&metrica=assinado",
  );
});

test("a rota dinâmica aceita qualquer slug válido e rejeita o resto", () => {
  assert.equal(slugDaRota("/emendas/parlamentar/qualquer-pessoa"), "qualquer-pessoa");
  assert.equal(slugDaRota("/emendas/parlamentar/com-mista-plan-orc-e-fiscalizacao/"), "com-mista-plan-orc-e-fiscalizacao");
  assert.equal(slugDaRota("/emendas/parlamentar/"), null);
  assert.equal(slugDaRota("/emendas"), null);
  assert.equal(slugDaRota("/emendas/parlamentar/Nome%20Com%20Espaco"), null);
  assert.equal(slugDaRota("/"), null);
  assert.equal(rotaDoPerfil("ana-alfa"), "/emendas/parlamentar/ana-alfa");
  assert.ok(slugValido("a-b-9"));
  assert.ok(!slugValido("a--b"));
  assert.ok(!slugValido(""));
});

// ---------------------------------------------------------------------------
// Conclusões neutras
// ---------------------------------------------------------------------------

function semPalavrasProibidas(texto: string) {
  for (const palavra of PALAVRAS_PROIBIDAS_NA_CONCLUSAO) {
    assert.ok(!new RegExp(`\\b${palavra}\\b`, "i").test(texto), `"${texto}" contém "${palavra}"`);
  }
}

test("a conclusão do perfil descreve acima/abaixo da média sem julgar", () => {
  const texto = conclusaoDoPerfil(resumo());
  assert.equal(
    texto,
    "O parlamentar está acima da média em valor das emendas assinadas, mas abaixo da média no percentual de execução.",
  );
  semPalavrasProibidas(texto);
});

test("a conclusão usa a métrica escolhida e o conector certo quando os dois lados concordam", () => {
  const texto = conclusaoDoPerfil(
    resumo({
      criterios: { ano_min: null, ano_max: null, uf: null, tipo_autoria: "todos", metrica: "cadastrado", coluna_da_metrica: "c", regra_execucao: "x", criterio_rateio: "y" },
      totais: { valor_base: "1500.00", percentual_execucao: 0.9 },
    }),
  );
  assert.equal(texto, "O parlamentar está acima da média em valor cadastrado nas propostas e acima da média no percentual de execução.");
});

test("execução ausente é dita como ausência, nunca como 0%", () => {
  const texto = conclusaoDoPerfil(resumo({ totais: { percentual_execucao: null, desembolso_atribuido: null } }));
  assert.ok(texto.includes("não tem percentual de execução apurado"));
  assert.ok(!texto.includes("0%"));
  semPalavrasProibidas(texto);
});

test("sem dados no período, a conclusão diz isso", () => {
  const texto = conclusaoDoPerfil(resumo({ totais: null }));
  assert.equal(texto, "Não há registros deste parlamentar no recorte selecionado.");
});

test("autor coletivo recebe o sujeito certo", () => {
  const base = resumo();
  const texto = conclusaoDoPerfil({ ...base, parlamentar: { ...base.parlamentar, tipo: "COMISSAO" } });
  assert.ok(texto.startsWith("O autor coletivo"));
});

test("a conclusão da comparação diz quem tem mais em cada medida, e só", () => {
  const a = resumo();
  const b = resumo({
    parlamentar: { ...resumo().parlamentar, nome: "BELTRANO", slug: "beltrano" },
    totais: { valor_base: "500.00", percentual_execucao: 0.9 },
  });
  const comparacao: RespostaComparacao = { a, b, criterios: a.criterios };
  const texto = conclusaoDaComparacao(comparacao);
  assert.equal(
    texto,
    "FULANA DE TAL possui maior valor das emendas assinadas, enquanto BELTRANO apresenta maior percentual de execução.",
  );
  semPalavrasProibidas(texto);
});

test("comparação com um lado sem dados não inventa vencedor", () => {
  const a = resumo();
  const b = resumo({ parlamentar: { ...resumo().parlamentar, nome: "BELTRANO", slug: "beltrano" }, totais: null });
  const texto = conclusaoDaComparacao({ a, b, criterios: a.criterios });
  assert.ok(texto.includes("BELTRANO não tem registros"));
  assert.ok(!texto.includes("maior"));
});

test("comparação com execução ausente de um lado declara a ausência", () => {
  const a = resumo();
  const b = resumo({
    parlamentar: { ...resumo().parlamentar, nome: "BELTRANO", slug: "beltrano" },
    totais: { valor_base: "500.00", percentual_execucao: null, desembolso_atribuido: null },
  });
  const texto = conclusaoDaComparacao({ a, b, criterios: a.criterios });
  assert.ok(texto.includes("FULANA DE TAL possui maior"));
  assert.ok(texto.includes("não está apurado"));
});

// ---------------------------------------------------------------------------
// Municípios e CSV
// ---------------------------------------------------------------------------

test("ordenar municípios deixa ausência por último e não recalcula nada", () => {
  const base = {
    abrangencia_territorial: "municipal",
    municipio_proponente: "X",
    proponentes: null,
    registros: 1,
    emendas: 1,
    propostas: 1,
    valor_cadastrado: "1",
    valor_assinado: "1",
    valor_base: "1",
    desembolso_atribuido: null,
    registros_zero_confirmado: 0,
    registros_sem_convenio: 0,
    registros_sem_desembolso: 0,
    percentual_execucao: null,
    posicao: 1,
  };
  const lista = [
    { ...base, cod_municipio_ibge: "1", percentual_execucao: null },
    { ...base, cod_municipio_ibge: "2", percentual_execucao: 0.2 },
    { ...base, cod_municipio_ibge: "3", percentual_execucao: 0.9 },
  ];
  assert.deepEqual(ordenarMunicipios(lista, "execucao").map((m) => m.cod_municipio_ibge), ["3", "2", "1"]);
  assert.deepEqual(lista.map((m) => m.cod_municipio_ibge), ["1", "2", "3"]); // não muta
});

test("o CSV das propostas separa cadastrado, assinado e desembolso e deixa ausência em branco", () => {
  const linha: LinhaProposta = {
    registro_id: "r1",
    ano_emenda: 2021,
    id_proposta: "P2",
    numero_proposta: "2/2021",
    chave_emenda: "K2",
    numero_emenda: "E2",
    impositiva: true,
    cod_municipio_ibge: "4300002",
    municipio_proponente: "BETAVILLE",
    uf_proponente: "RS",
    nome_proponente: "MUNICIPIO DE BETAVILLE",
    natureza_proponente: "publico_municipal",
    abrangencia_territorial: "municipal",
    valor_cadastrado: "150.00",
    valor_cadastrado_invalido: false,
    valor_assinado: "200.00",
    valor_base: "200.00",
    valor_zero_confirmado: false,
    desembolso_atribuido: null,
    percentual_execucao: null,
    estado_desembolso: "sem_convenio",
    rateio_estimado: false,
    situacao_proposta: "Aprovada",
    numero_convenio: null,
    situacao_convenio: null,
    objeto_proposta: "Posto",
    tipo_parlamentar: "INDIVIDUAL",
  };
  const csv = csvDasPropostas([linha]);
  const [cabecalho, corpo] = csv.replace("﻿", "").trim().split("\n");
  assert.ok(cabecalho.includes('"Valor cadastrado nas propostas";"Valor da emenda assinada";"Desembolso atribuído"'));
  assert.ok(corpo.includes('"150,00";"200,00";"";""'));
  assert.ok(corpo.includes('"proposta sem convênio"'));
  assert.ok(!corpo.includes('"0,00"'));
});


// ---------------------------------------------------------------------------
// Barra de resumo de uma seleção
//
// É a conta que a tela tem mais chance de errar, e ela erra de três jeitos
// diferentes: deduplicando valor, somando contagem, e tirando média de
// percentual. Um teste para cada.
// ---------------------------------------------------------------------------

function consolidado(parcial: Partial<RespostaConsolidado["totais"]> = {}): RespostaConsolidado {
  return {
    totais: {
      parlamentares: 3,
      registros: 160,
      emendas: 147,
      propostas: 120,
      municipios: 88,
      municipios_com_registro: 92,
      valor_cadastrado: "80000000.00",
      valor_assinado: "82400000.00",
      valor_base: "82400000.00",
      desembolso_atribuido: "61700000.00",
      registros_rateio_estimado: 12,
      registros_sem_convenio: 20,
      registros_sem_desembolso: 15,
      primeiro_ano: 2018,
      ultimo_ano: 2026,
      percentual_execucao: 0.749,
      ...parcial,
    },
    slugs_pedidos: ["um", "dois", "tres"],
    slugs_com_dados: ["um", "dois", "tres"],
    slugs_sem_dados: [],
    regra_contagem: "distintos no conjunto",
    regra_execucao_consolidada: "razão dos totais",
    criterios: {
      ano_min: 2018,
      ano_max: null,
      uf: "RS",
      tipo_autoria: "todos",
      metrica: "assinado",
      coluna_da_metrica: "valor_emenda_assinada",
      regra_execucao: "",
      criterio_rateio: "",
    },
  };
}

test("a barra de resumo mostra as sete medidas pedidas, na ordem", () => {
  assert.deepEqual(
    resumoDaSelecao(consolidado()).map((item) => item.chave),
    [
      "parlamentares",
      "emendas",
      "propostas",
      "municipios",
      "destinado",
      "desembolsado",
      "execucao",
    ],
  );
});

test("a frase da seleção segue a leitura pedida, com a grandeza por extenso", () => {
  assert.equal(
    fraseDaSelecao(consolidado()),
    "3 parlamentares selecionados · 147 emendas · 120 propostas únicas · " +
      "88 municípios únicos · R$ 82,4 milhões destinados · " +
      "R$ 61,7 milhões desembolsados pela União · 74,9% de execução",
  );
});

test("propostas e municípios são declarados ÚNICOS, e a regra de deduplicação vai na tela", () => {
  const itens = resumoDaSelecao(consolidado());
  const propostas = itens.find((item) => item.chave === "propostas");
  const municipios = itens.find((item) => item.chave === "municipios");
  assert.equal(propostas?.rotulo, "propostas únicas");
  assert.equal(municipios?.rotulo, "municípios únicos");
  assert.ok(propostas?.nota?.includes("conta uma vez"));
  assert.ok(municipios?.nota?.includes("conta uma vez"));
});

test("o valor destinado diz, na tela, que NÃO deduplica", () => {
  const destinado = resumoDaSelecao(consolidado()).find((item) => item.chave === "destinado");
  assert.ok(destinado?.nota?.includes("não deduplica"));
});

test("o desembolso vem explicado onde o número aparece, não em rodapé", () => {
  const item = resumoDaSelecao(consolidado()).find((chave) => chave.chave === "desembolsado");
  assert.equal(item?.rotulo, "desembolsado pela União");
  assert.equal(item?.nota, EXPLICACAO_DESEMBOLSO_ATRIBUIDO);
  // A frase precisa desfazer a leitura de "ele pagou".
  assert.ok(/não é pagamento feito pelo parlamentar/i.test(EXPLICACAO_DESEMBOLSO_ATRIBUIDO));
  assert.ok(/propor[çc]/i.test(EXPLICACAO_DESEMBOLSO_ATRIBUIDO));
});

test("a execução consolidada é a que o warehouse calculou, nunca uma média refeita na tela", () => {
  // Denominadores desiguais de propósito: a média simples dos percentuais
  // daria outro número, e a tela não pode ter como produzi-lo.
  const dados = consolidado({
    valor_base: "1200.00",
    desembolso_atribuido: "380.00",
    percentual_execucao: 380 / 1200,
  });
  const execucao = resumoDaSelecao(dados).find((item) => item.chave === "execucao");
  assert.equal(execucao?.valor, "31,7%");
  assert.ok(execucao?.nota?.includes("não a média dos percentuais"));
});

test("ausência de execução no conjunto é travessão, nunca 0%", () => {
  const dados = consolidado({ percentual_execucao: null, desembolso_atribuido: null });
  const itens = resumoDaSelecao(dados);
  assert.equal(itens.find((item) => item.chave === "execucao")?.valor, "—");
  assert.equal(itens.find((item) => item.chave === "desembolsado")?.valor, "—");
});

test("quem ficou sem registro no recorte é contado à parte, e não some", () => {
  const dados = { ...consolidado(), slugs_sem_dados: ["quatro", "cinco"] };
  const item = resumoDaSelecao(dados).find((chave) => chave.chave === "parlamentares");
  assert.equal(item?.nota, "2 sem registro no recorte");
});

test("um parlamentar selecionado sai no singular", () => {
  const dados = consolidado({ parlamentares: 1, emendas: 1, propostas: 1, municipios: 1 });
  const frase = fraseDaSelecao(dados);
  assert.ok(frase.startsWith("1 parlamentar selecionado · 1 emenda · 1 proposta única · 1 município único"));
});

test("moedaLonga escreve a grandeza por extenso e ausência como travessão", () => {
  assert.equal(moedaLonga("82400000.00"), "R$ 82,4 milhões");
  assert.equal(moedaLonga(1234), "R$ 1,2 mil");
  assert.equal(moedaLonga(null), "—");
  assert.equal(moedaLonga(0), "R$ 0");
});

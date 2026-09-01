import assert from "node:assert/strict";
import test from "node:test";
import {
  CASOU_POR_ROTULO,
  COLUNAS_BUSCA,
  campoDominante,
  FILTROS_VAZIOS,
  TEXTO_DESEMBOLSO,
  type FiltrosBusca,
  type LinhaEmenda,
  csvDaBusca,
  explicacaoDoRateio,
  leituraDoDesembolso,
  marcaDoRateio,
  moeda,
  montarQueryBusca,
  nomeDoArquivoCsv,
  paraNumero,
  planoDeExportacao,
  rotuloAutor,
  rotuloNumeroEmenda,
  rotuloPartido,
} from "../../src/utils/emendasBusca.ts";

/**
 * Regressões da busca de emendas no lado da tela.
 *
 * O que se testa aqui não é formatação: são as três regras que, quando
 * quebram, fazem o painel AFIRMAR coisa que o dado não sustenta.
 *
 * 1. Ausência nunca vira zero. `Number(null)` é 0 — é por esse buraco que
 *    "proposta sem convênio" vira "R$ 0,00 desembolsado pela União".
 * 2. Desembolso tem três estados, e os dois de ausência têm textos
 *    diferentes, porque são afirmações diferentes.
 * 3. O rateio no grão da emenda é ESTIMATIVA quando a proposta tem mais de
 *    uma emenda, e a tela precisa saber marcar.
 *
 * Mais a regra da exportação, que é de honestidade operacional: o teto é
 * declarado antes, e um resultado que não cabe bloqueia o arquivo em vez de
 * entregá-lo cortado.
 */

function linha(parcial: Partial<LinhaEmenda> = {}): LinhaEmenda {
  return {
    registro_id: "r-1",
    chave_emenda: "1000000000001|20230001",
    numero_emenda: "20230001",
    codigo_programa_emenda: "1000000000001",
    ano_emenda: 2023,
    id_proposta: "P1",
    numero_proposta: "1/2023",
    nome_parlamentar: "PAULO PIMENTA",
    tipo_parlamentar: "INDIVIDUAL",
    parlamentar_slug: "paulo-pimenta",
    partido: "PT",
    origem_do_partido: "automatico",
    cod_municipio_ibge: "4316907",
    municipio_proponente: "SANTA MARIA",
    nome_proponente: "MUNICIPIO DE SANTA MARIA",
    identificador_proponente: "00000000000001",
    natureza_proponente: "publico_municipal",
    abrangencia_territorial: "municipal",
    impositiva: true,
    valor_destinado: "200000.00",
    situacao_proposta: "Proposta/Plano de Trabalho Aprovados",
    objeto_proposta: "PAVIMENTACAO ASFALTICA",
    numero_convenio: "111111",
    situacao_convenio: "Em execução",
    registros_na_proposta: 1,
    estado_desembolso: "com_desembolso",
    valor_desembolsado_uniao: "150000.00",
    rateio_estimado: false,
    casou_por: [],
    ...parcial,
  };
}

// ---------------------------------------------------------------------------
// Regra 1: ausência nunca vira zero
// ---------------------------------------------------------------------------

test("paraNumero devolve null para ausência, e não zero", () => {
  // É a armadilha inteira num teste: Number(null) === 0 e Number("") === 0.
  assert.equal(paraNumero(null), null);
  assert.equal(paraNumero(undefined), null);
  assert.equal(paraNumero(""), null);
  assert.equal(paraNumero("abacaxi"), null);
  // E o que É número continua número, inclusive o zero de verdade.
  assert.equal(paraNumero(0), 0);
  assert.equal(paraNumero("150000.00"), 150000);
  assert.equal(paraNumero(150000), 150000);
});

test("moeda escreve travessão na ausência, nunca R$ 0,00", () => {
  assert.equal(moeda(null), "—");
  assert.equal(moeda(undefined), "—");
  assert.equal(moeda(""), "—");
  // Zero de verdade continua zero: é diferente de não haver dado.
  assert.match(moeda(0), /0,00/);
});

// ---------------------------------------------------------------------------
// Regra 2: três estados de desembolso
// ---------------------------------------------------------------------------

test("os três estados de desembolso têm leituras diferentes", () => {
  const comDesembolso = leituraDoDesembolso(
    linha({ estado_desembolso: "com_desembolso", valor_desembolsado_uniao: "150000.00" }),
  );
  assert.equal(comDesembolso.tipo, "valor");
  assert.match(comDesembolso.texto, /150\.000,00/);

  const semEvento = leituraDoDesembolso(
    linha({ estado_desembolso: "sem_desembolso", valor_desembolsado_uniao: null }),
  );
  assert.equal(semEvento.tipo, "ausencia");
  assert.equal(semEvento.texto, "sem desembolso registrado");

  const semConvenio = leituraDoDesembolso(
    linha({ estado_desembolso: "sem_convenio", valor_desembolsado_uniao: null }),
  );
  assert.equal(semConvenio.tipo, "ausencia");
  assert.equal(semConvenio.texto, "sem convênio registrado");

  // E os dois textos de ausência são DIFERENTES entre si: "não há convênio" e
  // "há convênio sem desembolso" são fatos distintos sobre a mesma emenda.
  assert.notEqual(semEvento.texto, semConvenio.texto);
});

test("valor sobrando num estado de ausência não vira número na tela", () => {
  // Defesa contra o dia em que o backend mandar 0 junto com 'sem_convenio':
  // o estado manda, não o número.
  const leitura = leituraDoDesembolso(
    linha({ estado_desembolso: "sem_convenio", valor_desembolsado_uniao: 0 }),
  );

  assert.equal(leitura.tipo, "ausencia");
  assert.equal(leitura.texto, "sem convênio registrado");
});

test("cada estado tem um texto longo próprio", () => {
  const textos = Object.values(TEXTO_DESEMBOLSO);
  assert.equal(new Set(textos).size, 3);
  // O rótulo do estado positivo é o honesto: saída do cofre federal.
  assert.equal(TEXTO_DESEMBOLSO.com_desembolso, "Desembolsado pela União");
  for (const texto of textos) {
    assert.doesNotMatch(texto, /recebid|aplicad/i);
  }
});

// ---------------------------------------------------------------------------
// Regra 3: rateio identidade x estimativa
// ---------------------------------------------------------------------------

test("rateio de proposta com mais de uma emenda é marcado como estimativa", () => {
  const estimada = linha({ rateio_estimado: true, registros_na_proposta: 3 });

  assert.equal(marcaDoRateio(estimada), "estimativa");
  const explicacao = explicacaoDoRateio(estimada);
  assert.match(explicacao ?? "", /[Ee]stimativa/);
  assert.match(explicacao ?? "", /3 emendas/);
  // A frase precisa dizer de onde vem a limitação, não só que é estimativa.
  assert.match(explicacao ?? "", /por convênio/);
});

test("rateio de emenda única na proposta é identidade, não estimativa", () => {
  const identidade = linha({ rateio_estimado: false, registros_na_proposta: 1 });

  assert.equal(marcaDoRateio(identidade), "convenio");
  const explicacao = explicacaoDoRateio(identidade);
  assert.match(explicacao ?? "", /única emenda/);
  assert.match(explicacao ?? "", /não há repartição/);
});

test("sem desembolso não há rateio a marcar nem a explicar", () => {
  for (const estado of ["sem_desembolso", "sem_convenio"] as const) {
    const sem = linha({ estado_desembolso: estado, valor_desembolsado_uniao: null });
    assert.equal(marcaDoRateio(sem), null);
    assert.equal(explicacaoDoRateio(sem), null);
  }
});

// ---------------------------------------------------------------------------
// Sujeira conhecida
// ---------------------------------------------------------------------------

test("autor sem nome no cadastro não ganha nome inventado", () => {
  assert.equal(
    rotuloAutor(linha({ nome_parlamentar: null })),
    "Autor não informado no cadastro",
  );
  assert.equal(
    rotuloAutor(linha({ nome_parlamentar: "   " })),
    "Autor não informado no cadastro",
  );
  assert.equal(rotuloAutor(linha()), "PAULO PIMENTA");
});

test("numero_emenda com a string 'null' não imprime 'null' na tela", () => {
  // Sujeira da origem: uma linha do RS tem a palavra gravada no campo. Ela
  // não é escondida — só é lida como o que é.
  assert.equal(rotuloNumeroEmenda(linha({ numero_emenda: "null" })), "sem número informado");
  assert.equal(rotuloNumeroEmenda(linha({ numero_emenda: "NULL" })), "sem número informado");
  assert.equal(rotuloNumeroEmenda(linha({ numero_emenda: null })), "sem número informado");
  assert.equal(rotuloNumeroEmenda(linha()), "20230001");
});

test("categorias sem legenda saem em português, não em caixa alta crua", () => {
  assert.equal(rotuloPartido("SEM PARTIDO ATRIBUIVEL"), "Sem partido atribuível");
  assert.equal(rotuloPartido("NAO IDENTIFICADO"), "Não identificado");
  assert.equal(rotuloPartido("PT"), "PT");
  assert.equal(rotuloPartido(null), "Não informado");
});

// ---------------------------------------------------------------------------
// Consulta
// ---------------------------------------------------------------------------

test("a query só carrega o que está preenchido", () => {
  const query = montarQueryBusca(
    { ...FILTROS_VAZIOS, q: "santa maria", anoMin: 2018 },
    { offset: 0, limit: 50, sortBy: "valor", order: "desc" },
  );

  assert.match(query, /q=santa%20maria/);
  assert.match(query, /ano_min=2018/);
  assert.match(query, /limit=50/);
  // Filtro vazio NÃO entra: `partido=` faria o backend filtrar por
  // partido nenhum e devolver lista vazia sem ninguém entender por quê.
  assert.doesNotMatch(query, /partido=/);
  assert.doesNotMatch(query, /parlamentar=/);
  assert.doesNotMatch(query, /desembolso=/);
});

test("a query escapa o termo, inclusive a barra vertical da chave", () => {
  const query = montarQueryBusca({
    ...FILTROS_VAZIOS,
    q: "1000000000001|20230001",
  });

  assert.match(query, /q=1000000000001%7C20230001/);
});

test("filtro numérico com zero continua entrando na query", () => {
  // `valor_min=0` é um filtro legítimo e não pode cair no teste de vazio.
  const query = montarQueryBusca({ ...FILTROS_VAZIOS, valorMin: 0 });

  assert.match(query, /valor_min=0/);
});

test("toda coluna ordenável aponta para uma chave que o backend aceita", () => {
  // Espelha EMENDA_BUSCA_SORTS. Uma chave inventada aqui vira 422 no clique.
  const aceitas = new Set([
    "valor",
    "desembolsado",
    "ano",
    "municipio",
    "parlamentar",
    "partido",
    "emenda",
    "proposta",
  ]);
  for (const coluna of COLUNAS_BUSCA) {
    if (coluna.sortBy) assert.ok(aceitas.has(coluna.sortBy), coluna.sortBy);
  }
  // E o autor é coluna fixa: a busca é estadual, "de quem é isto" faz parte
  // do resultado e não pode sumir num ajuste de layout.
  assert.ok(COLUNAS_BUSCA.some((coluna) => coluna.chave === "autor"));
});

// ---------------------------------------------------------------------------
// Exportação: teto declarado antes, nunca arquivo cortado
// ---------------------------------------------------------------------------

test("o teto é declarado antes de exportar, com o tamanho do recorte", () => {
  const plano = planoDeExportacao(1200, 5000);

  assert.equal(plano.situacao, "cabe");
  assert.match(plano.mensagem, /1\.200/);
  assert.match(plano.mensagem, /5\.000/);
  // Diz que exporta o filtro inteiro, não a página visível.
  assert.match(plano.mensagem, /não só a página visível/);
});

test("resultado acima do teto bloqueia e diz quantas linhas ficariam de fora", () => {
  const plano = planoDeExportacao(18706, 5000);

  assert.equal(plano.situacao, "excede");
  if (plano.situacao !== "excede") return;
  assert.equal(plano.excedente, 13706);
  assert.match(plano.mensagem, /13\.706/);
  // E convida a refinar, em vez de entregar um arquivo cortado em silêncio.
  assert.match(plano.mensagem, /[Rr]efine o filtro/);
  assert.match(plano.mensagem, /não sai cortado/);
});

test("no limite exato do teto ainda exporta", () => {
  assert.equal(planoDeExportacao(5000, 5000).situacao, "cabe");
  assert.equal(planoDeExportacao(5001, 5000).situacao, "excede");
});

test("filtro sem resultado não oferece exportação", () => {
  const plano = planoDeExportacao(0, 5000);

  assert.equal(plano.situacao, "vazio");
  assert.match(plano.mensagem, /[Nn]ada a exportar/);
});

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

function celulas(csv: string): string[][] {
  return csv
    .replace(/^﻿/, "")
    .trim()
    .split("\n")
    .map((linha) => linha.split(";").map((celula) => celula.replace(/^"|"$/g, "")));
}

test("o CSV traz o autor, o valor destinado e o desembolso rateado", () => {
  const [cabecalho, dados] = celulas(csvDaBusca([linha()]));

  assert.ok(cabecalho.includes("autor"));
  assert.ok(cabecalho.includes("valor_destinado"));
  assert.ok(cabecalho.includes("valor_desembolsado_uniao"));
  assert.equal(dados[cabecalho.indexOf("autor")], "PAULO PIMENTA");
  assert.equal(dados[cabecalho.indexOf("valor_destinado")], "200000");
  assert.equal(dados[cabecalho.indexOf("valor_desembolsado_uniao")], "150000");
});

test("na planilha, ausência de desembolso é célula VAZIA, nunca 0", () => {
  // O motivo: quem abre a planilha soma a coluna. Um 0 gravado onde não houve
  // apuração vira "a União não pagou nada" numa conta que ninguém conferiu.
  const csv = csvDaBusca([
    linha({
      registro_id: "sem-convenio",
      estado_desembolso: "sem_convenio",
      valor_desembolsado_uniao: null,
      numero_convenio: null,
    }),
    linha({
      registro_id: "sem-evento",
      estado_desembolso: "sem_desembolso",
      valor_desembolsado_uniao: null,
    }),
  ]);
  const [cabecalho, semConvenio, semEvento] = celulas(csv);
  const coluna = cabecalho.indexOf("valor_desembolsado_uniao");
  const estado = cabecalho.indexOf("estado_do_desembolso");

  assert.equal(semConvenio[coluna], "");
  assert.equal(semEvento[coluna], "");
  assert.notEqual(semConvenio[coluna], "0");
  // E a coluna ao lado diz QUAL das duas ausências é.
  assert.equal(semConvenio[estado], "Proposta sem convênio registrado");
  assert.equal(semEvento[estado], "Convênio sem desembolso registrado");
});

test("o CSV separa estimativa de valor medido, linha a linha", () => {
  const csv = csvDaBusca([
    linha({ registro_id: "unica", rateio_estimado: false, registros_na_proposta: 1 }),
    linha({ registro_id: "dividida", rateio_estimado: true, registros_na_proposta: 2 }),
  ]);
  const [cabecalho, unica, dividida] = celulas(csv);
  const coluna = cabecalho.indexOf("base_do_desembolso");

  assert.match(unica[coluna], /convenio/);
  assert.match(dividida[coluna], /estimativa/);
});

test("o CSV usa o dialeto do projeto: BOM, ponto e vírgula e anti-injeção", () => {
  const csv = csvDaBusca([
    linha({ nome_proponente: "=SOMA(A1:A9)", objeto_proposta: 'aspas " no meio' }),
  ]);

  assert.ok(csv.startsWith("﻿"), "sem BOM, o Excel lê acento errado");
  assert.ok(csv.includes(";"), "o separador do projeto é o ponto e vírgula");
  // Fórmula prefixada com apóstrofo: o Excel não a executa ao abrir.
  assert.ok(csv.includes("'=SOMA(A1:A9)"));
  assert.ok(csv.includes('aspas "" no meio'));
});

test("o CSV traduz a sujeira conhecida em vez de repassar 'null'", () => {
  const csv = csvDaBusca([
    linha({ numero_emenda: "null", nome_parlamentar: null, tipo_parlamentar: "SEM TIPO" }),
  ]);
  const [cabecalho, dados] = celulas(csv);

  assert.equal(dados[cabecalho.indexOf("numero_emenda")], "sem número informado");
  assert.equal(dados[cabecalho.indexOf("autor")], "Autor não informado no cadastro");
  // A chave crua continua na planilha: é por ela que se volta ao cadastro.
  assert.equal(dados[cabecalho.indexOf("chave_emenda")], "1000000000001|20230001");
});

test("o nome do arquivo distingue o recorte da candidatura do estadual", () => {
  const data = new Date(2026, 8, 1);
  const estadual = nomeDoArquivoCsv(FILTROS_VAZIOS, data);
  const daCandidatura = nomeDoArquivoCsv(
    { ...FILTROS_VAZIOS, parlamentar: "Paulo Pimenta" } as FiltrosBusca,
    data,
  );

  assert.equal(estadual, "emendas-estado-20260901.csv");
  assert.equal(daCandidatura, "emendas-paulo-pimenta-20260901.csv");
});


test("a leitura dominante é a de maior contagem, e só existe com mais de uma", () => {
  // É ela que decide quais linhas ganham etiqueta: as 402 do parlamentar
  // ficam limpas, e a 1 do objeto da proposta (a ponte sobre o arroio
  // homônimo) sai marcada — sem a etiqueta, ela passa por emenda da
  // candidatura.
  assert.equal(
    campoDominante([
      { campo: "nome_parlamentar", rotulo: "Parlamentar", total: 402 },
      { campo: "objeto_proposta", rotulo: "Objeto da proposta", total: 1 },
    ]),
    "nome_parlamentar",
  );
  // Uma leitura só não tem "dominante": etiquetar tudo seria ruído.
  assert.equal(
    campoDominante([{ campo: "numero_emenda", rotulo: "Número da emenda", total: 116 }]),
    null,
  );
  assert.equal(campoDominante([]), null);
  // Todo campo que o motor pode devolver tem rótulo curto para a etiqueta.
  for (const campo of ["objeto_proposta", "id_proposta", "numero_convenio", "municipio_proponente"]) {
    assert.ok(CASOU_POR_ROTULO[campo], campo);
  }
});

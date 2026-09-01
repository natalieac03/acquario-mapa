import { createCsv, formatCsvDecimal, type CsvCell } from "./csv.ts";

/**
 * Busca de emendas: contrato, rótulos e exportação.
 *
 * Módulo puro de propósito — nada aqui importa `auth/api`, que lê
 * `import.meta.env` e só existe no navegador. É o que permite a suíte de
 * `scripts/tests/` exercitar as regras que realmente importam nesta tela sem
 * subir React nem servidor.
 *
 * NENHUM número é calculado aqui. Quem soma, rateia e classifica é o
 * warehouse; este arquivo traduz o que ele devolve para português e para CSV.
 * Duas somas independentes divergem no dia em que uma das duas muda.
 *
 * As três regras editorais desta tela vivem aqui, e é por isso que elas têm
 * teste:
 *
 * 1. **Ausência nunca vira zero.** `Number(null)` é 0 e `Number("")` é 0 —
 *    é assim que "não há convênio" vira "R$ 0,00 desembolsado" sem ninguém
 *    perceber. Todo valor passa por `paraNumero`, que devolve `null`.
 * 2. **Desembolso tem TRÊS estados.** "Com desembolso", "convênio sem
 *    desembolso registrado" e "proposta sem convênio registrado" são
 *    afirmações diferentes, e nenhuma das duas últimas é execução zero.
 * 3. **O rateio no grão da emenda é estimativa quando a proposta tem mais de
 *    uma emenda.** A fonte só registra desembolso por CONVÊNIO, nunca por
 *    emenda.
 */

/** Valores monetários chegam como número ou string, conforme o serializador. */
export type ValorApi = number | string | null;

/** Os três estados de desembolso, como o warehouse os nomeia. */
export type EstadoDesembolso =
  | "com_desembolso"
  | "sem_desembolso"
  | "sem_convenio";

export type LinhaEmenda = {
  registro_id: string;
  chave_emenda: string;
  numero_emenda: string | null;
  codigo_programa_emenda: string | null;
  ano_emenda: number | null;
  id_proposta: string;
  numero_proposta: string | null;
  nome_parlamentar: string | null;
  tipo_parlamentar: string | null;
  parlamentar_slug: string | null;
  partido: string | null;
  origem_do_partido: string | null;
  cod_municipio_ibge: string | null;
  municipio_proponente: string | null;
  nome_proponente: string | null;
  identificador_proponente: string | null;
  natureza_proponente: string | null;
  abrangencia_territorial: string | null;
  impositiva: boolean | null;
  valor_destinado: ValorApi;
  situacao_proposta: string | null;
  objeto_proposta: string | null;
  numero_convenio: string | null;
  situacao_convenio: string | null;
  registros_na_proposta: number | null;
  estado_desembolso: EstadoDesembolso;
  valor_desembolsado_uniao: ValorApi;
  rateio_estimado: boolean;
  /** Por qual campo esta linha casou com o termo. Vazio quando não houve termo. */
  casou_por: string[];
};

export type InterpretacaoTermo = {
  campo: string;
  rotulo: string;
  total: number;
};

/**
 * Uma emenda candidata: o que a tela precisa mostrar para alguém ESCOLHER
 * entre chaves que compartilham o mesmo número.
 */
export type EmendaCandidata = {
  chave_emenda: string;
  numero_emenda: string | null;
  codigo_programa_emenda: string | null;
  nome_parlamentar: string | null;
  tipo_parlamentar: string | null;
  partido: string | null;
  primeiro_ano: number | null;
  ultimo_ano: number | null;
  quantidade_registros: number;
  quantidade_municipios: number;
  valor_destinado: ValorApi;
};

export type RespostaBusca = {
  items: LinhaEmenda[];
  /** Registros emenda × proposta. NÃO é o número de emendas. */
  total: number;
  /**
   * Emendas distintas em TODO o resultado. Diverge de `total` sempre que uma
   * emenda rega mais de uma proposta — no RS, uma chega a regar 15.
   */
  emendas_distintas: number;
  /**
   * As candidatas, quando o termo casou mais de uma emenda por identificador.
   * Vazia em texto livre e quando só há uma.
   */
  candidatas: EmendaCandidata[];
  offset: number;
  limit: number;
  termo: {
    texto: string | null;
    interpretacoes: InterpretacaoTermo[];
    texto_livre: boolean;
  };
  teto_exportacao: number;
  criterio_rateio: string;
};

export type DetalheEmenda = {
  chave_emenda: string;
  numero_emenda: string | null;
  codigo_programa_emenda: string | null;
  nome_parlamentar: string | null;
  tipo_parlamentar: string | null;
  partido: string | null;
  origem_do_partido: string | null;
  impositiva: boolean | null;
  primeiro_ano: number | null;
  ultimo_ano: number | null;
  valor_destinado: ValorApi;
  valor_desembolsado_uniao: ValorApi;
  quantidade_registros: number;
  quantidade_propostas: number;
  quantidade_municipios: number;
  registros_com_desembolso: number;
  registros_sem_desembolso: number;
  registros_sem_convenio: number;
  registros_rateio_estimado: number;
  criterio_rateio: string;
  propostas: LinhaEmenda[];
};

export type FiltrosBusca = {
  q: string;
  anoMin: number;
  anoMax?: number;
  /** Recorte da candidatura: nome do autor, ou null para o estado inteiro. */
  parlamentar: string | null;
  ibgeCode: string | null;
  partido: string | null;
  tipoParlamentar: string | null;
  situacaoProposta: string | null;
  situacaoConvenio: string | null;
  abrangencia: string | null;
  natureza: string | null;
  desembolso: EstadoDesembolso | null;
  valorMin: number | null;
  valorMax: number | null;
};

export const FILTROS_VAZIOS: FiltrosBusca = {
  q: "",
  anoMin: 2018,
  parlamentar: null,
  ibgeCode: null,
  partido: null,
  tipoParlamentar: null,
  situacaoProposta: null,
  situacaoConvenio: null,
  abrangencia: null,
  natureza: null,
  desembolso: null,
  valorMin: null,
  valorMax: null,
};

// ---------------------------------------------------------------------------
// Leitura de valores
// ---------------------------------------------------------------------------

/**
 * Converte para número SEM transformar ausência em zero.
 *
 * `Number(null)` é 0 e `Number("")` é 0: é por esse buraco que "não há
 * convênio registrado" vira "R$ 0,00 desembolsado pela União" numa tela de
 * campanha, e vira munição errada.
 */
export function paraNumero(valor: ValorApi | undefined): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

const MOEDA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** Ausência sai como travessão, como no resto do painel — nunca como R$ 0,00. */
export function moeda(valor: ValorApi | undefined): string {
  const numero = paraNumero(valor);
  return numero === null ? "—" : MOEDA.format(numero);
}

// ---------------------------------------------------------------------------
// Os três estados de desembolso
// ---------------------------------------------------------------------------

/**
 * Texto próprio para cada estado. São três afirmações diferentes sobre o
 * mundo, e escrever a mesma coisa em duas delas apagaria a diferença:
 *
 * - `com_desembolso`: a União tirou dinheiro do cofre para o convênio;
 * - `sem_desembolso`: existe convênio, e ele não tem nenhum evento de
 *   desembolso nesta carga. Pode ser convênio novo, anulado ou parado;
 * - `sem_convenio`: a proposta foi emendada mas nunca virou convênio. Não há
 *   o que desembolsar — e isso não é "a União não pagou".
 */
export const TEXTO_DESEMBOLSO: Record<EstadoDesembolso, string> = {
  com_desembolso: "Desembolsado pela União",
  sem_desembolso: "Convênio sem desembolso registrado",
  sem_convenio: "Proposta sem convênio registrado",
};

/** Versão curta, para a célula da tabela. */
export const TEXTO_DESEMBOLSO_CURTO: Record<EstadoDesembolso, string> = {
  com_desembolso: "—",
  sem_desembolso: "sem desembolso registrado",
  sem_convenio: "sem convênio registrado",
};

/**
 * O que a célula "desembolsado pela União" mostra.
 *
 * Devolve o valor formatado quando há execução apurada, e o MOTIVO da
 * ausência quando não há. O tipo separa os dois casos para a tela não poder
 * escrever um no lugar do outro por descuido.
 */
export function leituraDoDesembolso(
  linha: Pick<LinhaEmenda, "estado_desembolso" | "valor_desembolsado_uniao">,
): { tipo: "valor"; texto: string } | { tipo: "ausencia"; texto: string } {
  const valor = paraNumero(linha.valor_desembolsado_uniao);
  if (linha.estado_desembolso === "com_desembolso" && valor !== null) {
    return { tipo: "valor", texto: MOEDA.format(valor) };
  }
  return {
    tipo: "ausencia",
    texto: TEXTO_DESEMBOLSO_CURTO[linha.estado_desembolso] ?? "não informado",
  };
}

// ---------------------------------------------------------------------------
// Rateio: identidade x estimativa
// ---------------------------------------------------------------------------

/**
 * A frase que explica o número de desembolso da linha.
 *
 * A fonte só registra desembolso por CONVÊNIO — ela nunca diz qual emenda
 * pagou o quê. Quando a proposta tem uma emenda só, o rateio é a identidade e
 * o número É o do convênio. Quando tem mais de uma, é repartição proporcional
 * ao valor assinado, e a tela precisa dizer que é estimativa.
 */
export function explicacaoDoRateio(
  linha: Pick<
    LinhaEmenda,
    "estado_desembolso" | "rateio_estimado" | "registros_na_proposta"
  >,
): string | null {
  if (linha.estado_desembolso !== "com_desembolso") return null;
  if (!linha.rateio_estimado) {
    return (
      "Valor do próprio convênio: esta é a única emenda da proposta, então " +
      "não há repartição. A fonte registra desembolso por convênio, nunca " +
      "por emenda."
    );
  }
  const quantas = linha.registros_na_proposta ?? 0;
  return (
    `Estimativa: a proposta tem ${quantas} emendas, e a fonte só registra ` +
    "desembolso por convênio. O valor foi repartido na proporção das emendas " +
    "assinadas de cada uma."
  );
}

/** Marca curta ao lado do valor. `null` quando não há valor a marcar. */
export function marcaDoRateio(
  linha: Pick<LinhaEmenda, "estado_desembolso" | "rateio_estimado">,
): "estimativa" | "convenio" | null {
  if (linha.estado_desembolso !== "com_desembolso") return null;
  return linha.rateio_estimado ? "estimativa" : "convenio";
}

// ---------------------------------------------------------------------------
// Sujeira conhecida: mostrar como o que é, sem inventar
// ---------------------------------------------------------------------------

/**
 * Nome do autor.
 *
 * 96 registros do RS têm `nome_parlamentar` NULL e `tipo_parlamentar`
 * 'SEM TIPO'. Não inventamos nome nem escondemos a linha: dizemos que o
 * cadastro não informa, e o tipo continua visível ao lado.
 */
export function rotuloAutor(
  linha: Pick<LinhaEmenda, "nome_parlamentar">,
): string {
  const nome = linha.nome_parlamentar?.trim();
  return nome ? nome : "Autor não informado no cadastro";
}

/**
 * Número da emenda.
 *
 * Uma linha do RS tem a string literal `'null'` gravada no campo — sujeira da
 * origem, não ausência de dado nosso. Ela aparece como "sem número informado"
 * em vez de imprimir a palavra "null" na tela, e a linha continua na lista
 * com seu valor contando no total.
 */
export function rotuloNumeroEmenda(
  linha: Pick<LinhaEmenda, "numero_emenda">,
): string {
  const numero = linha.numero_emenda?.trim();
  if (!numero || numero.toLowerCase() === "null") {
    return "sem número informado";
  }
  return numero;
}

const ROTULO_CATEGORIA_PARTIDO: Record<string, string> = {
  "SEM PARTIDO ATRIBUIVEL": "Sem partido atribuível",
  "NAO IDENTIFICADO": "Não identificado",
};

export function rotuloPartido(partido: string | null): string {
  if (!partido) return "Não informado";
  return ROTULO_CATEGORIA_PARTIDO[partido] ?? partido;
}

// ---------------------------------------------------------------------------
// Consulta
// ---------------------------------------------------------------------------

/**
 * Monta a query da rota de busca. Só o que está preenchido entra — mandar
 * `partido=` vazio faria o backend filtrar por partido nenhum.
 */
export function montarQueryBusca(
  filtros: FiltrosBusca,
  paginacao: {
    offset?: number;
    limit?: number;
    sortBy?: string;
    order?: "asc" | "desc";
  } = {},
): string {
  const partes: string[] = [];
  const juntar = (chave: string, valor: string | number | null | undefined) => {
    if (valor === null || valor === undefined || valor === "") return;
    partes.push(`${chave}=${encodeURIComponent(String(valor))}`);
  };
  juntar("q", filtros.q.trim());
  juntar("ano_min", filtros.anoMin);
  juntar("ano_max", filtros.anoMax);
  juntar("parlamentar", filtros.parlamentar);
  juntar("ibge_code", filtros.ibgeCode);
  juntar("partido", filtros.partido);
  juntar("tipo_parlamentar", filtros.tipoParlamentar);
  juntar("situacao_proposta", filtros.situacaoProposta);
  juntar("situacao_convenio", filtros.situacaoConvenio);
  juntar("abrangencia", filtros.abrangencia);
  juntar("natureza", filtros.natureza);
  juntar("desembolso", filtros.desembolso);
  juntar("valor_min", filtros.valorMin);
  juntar("valor_max", filtros.valorMax);
  juntar("offset", paginacao.offset);
  juntar("limit", paginacao.limit);
  juntar("sort_by", paginacao.sortBy);
  juntar("order", paginacao.order);
  return partes.join("&");
}

// ---------------------------------------------------------------------------
// Colunas da tabela
// ---------------------------------------------------------------------------

/**
 * As colunas da lista, com a chave de ordenação que o backend aceita.
 * `sortBy: null` marca coluna que o warehouse não sabe ordenar — e a tela
 * simplesmente não oferece o clique, em vez de ordenar só a página visível e
 * dar a impressão de que ordenou tudo.
 */
export const COLUNAS_BUSCA = [
  { chave: "emenda", rotulo: "Emenda", sortBy: "emenda" },
  { chave: "ano", rotulo: "Ano", sortBy: "ano" },
  { chave: "autor", rotulo: "Autor", sortBy: "parlamentar" },
  { chave: "partido", rotulo: "Partido", sortBy: "partido" },
  { chave: "municipio", rotulo: "Município", sortBy: "municipio" },
  { chave: "proponente", rotulo: "Proponente", sortBy: null },
  { chave: "destinado", rotulo: "Destinado", sortBy: "valor" },
  {
    chave: "desembolsado",
    rotulo: "Desembolsado pela União",
    sortBy: "desembolsado",
  },
  { chave: "situacao", rotulo: "Situação", sortBy: null },
] as const;

// ---------------------------------------------------------------------------
// Exportação
// ---------------------------------------------------------------------------

export type PlanoDeExportacao =
  | { situacao: "vazio"; mensagem: string }
  | { situacao: "cabe"; linhas: number; mensagem: string }
  | { situacao: "excede"; teto: number; excedente: number; mensagem: string };

const NUMERO = new Intl.NumberFormat("pt-BR");

/**
 * O que dizer sobre a exportação ANTES de exportar.
 *
 * O teto é do motor (`teto_exportacao` na resposta), não da tela. Quando o
 * resultado passa dele, a exportação não acontece: o usuário fica sabendo
 * quantas linhas ficariam de fora e é convidado a refinar. Entregar um
 * arquivo cortado no teto seria pior que não entregar — quem abre a planilha
 * não tem como saber que ela está incompleta, e vai somar a coluna.
 */
export function planoDeExportacao(
  total: number,
  teto: number,
): PlanoDeExportacao {
  if (total <= 0) {
    return {
      situacao: "vazio",
      mensagem: "Nenhuma emenda no filtro atual — nada a exportar.",
    };
  }
  if (total > teto) {
    const excedente = total - teto;
    return {
      situacao: "excede",
      teto,
      excedente,
      mensagem:
        `O filtro atual tem ${NUMERO.format(total)} emendas e a exportação ` +
        `vai até ${NUMERO.format(teto)} — ${NUMERO.format(excedente)} ficariam ` +
        "de fora. Refine o filtro (por ano, município, partido ou autor) até " +
        "caber; o arquivo não sai cortado.",
    };
  }
  return {
    situacao: "cabe",
    linhas: total,
    mensagem:
      `Exporta as ${NUMERO.format(total)} emendas do filtro atual, não só a ` +
      `página visível. O teto de uma exportação é ${NUMERO.format(teto)} linhas.`,
  };
}

const CABECALHO_CSV = [
  "chave_emenda",
  "numero_emenda",
  "codigo_programa_emenda",
  "ano_emenda",
  "autor",
  "tipo_autor",
  "partido",
  "origem_do_partido",
  "cod_municipio_ibge",
  "municipio_proponente",
  "nome_proponente",
  "cnpj_proponente",
  "abrangencia_territorial",
  "id_proposta",
  "numero_proposta",
  "objeto_proposta",
  "situacao_proposta",
  "numero_convenio",
  "situacao_convenio",
  "impositiva",
  "valor_destinado",
  "valor_desembolsado_uniao",
  "estado_do_desembolso",
  "base_do_desembolso",
];

/**
 * CSV do resultado, no dialeto do projeto (`createCsv` já põe BOM, `;` e a
 * proteção contra injeção de fórmula).
 *
 * Duas decisões que a planilha herda da tela:
 *
 * - `valor_desembolsado_uniao` fica VAZIO quando não há execução apurada, e
 *   nunca 0. A coluna `estado_do_desembolso` ao lado diz qual das duas
 *   ausências é — quem somar a coluna de valor não vai ter inventado
 *   execução onde não há;
 * - `base_do_desembolso` diz, linha a linha, se o número é o do convênio
 *   (emenda única na proposta) ou uma repartição proporcional. Sem essa
 *   coluna, a planilha faria toda estimativa passar por medição.
 */
export function csvDaBusca(linhas: LinhaEmenda[]): string {
  const corpo: CsvCell[][] = linhas.map((linha) => {
    const destinado = paraNumero(linha.valor_destinado);
    const desembolsado = paraNumero(linha.valor_desembolsado_uniao);
    const comDesembolso = linha.estado_desembolso === "com_desembolso";
    return [
      linha.chave_emenda,
      rotuloNumeroEmenda(linha),
      linha.codigo_programa_emenda ?? "",
      linha.ano_emenda ?? "",
      rotuloAutor(linha),
      linha.tipo_parlamentar ?? "",
      rotuloPartido(linha.partido),
      linha.origem_do_partido ?? "",
      linha.cod_municipio_ibge ?? "",
      linha.municipio_proponente ?? "",
      linha.nome_proponente ?? "",
      linha.identificador_proponente ?? "",
      linha.abrangencia_territorial ?? "",
      linha.id_proposta,
      linha.numero_proposta ?? "",
      linha.objeto_proposta ?? "",
      linha.situacao_proposta ?? "",
      linha.numero_convenio ?? "",
      linha.situacao_convenio ?? "",
      linha.impositiva ? "sim" : "nao",
      destinado === null ? "" : formatCsvDecimal(destinado),
      // Vazio, nunca zero: a coluna ao lado diz por quê.
      comDesembolso && desembolsado !== null
        ? formatCsvDecimal(desembolsado)
        : "",
      TEXTO_DESEMBOLSO[linha.estado_desembolso] ?? "não informado",
      comDesembolso
        ? linha.rateio_estimado
          ? "estimativa (proposta com mais de uma emenda)"
          : "valor do convenio (emenda unica na proposta)"
        : "",
    ];
  });
  return createCsv(CABECALHO_CSV, corpo);
}

/** Nome do arquivo, com a marca do recorte para não sobrescrever o anterior. */
export function nomeDoArquivoCsv(filtros: FiltrosBusca, data = new Date()): string {
  const carimbo = [
    data.getFullYear(),
    String(data.getMonth() + 1).padStart(2, "0"),
    String(data.getDate()).padStart(2, "0"),
  ].join("");
  const recorte = filtros.parlamentar
    ? filtros.parlamentar
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    : "estado";
  return `emendas-${recorte}-${carimbo}.csv`;
}

// ---------------------------------------------------------------------------
// Facetas: quantos resultados cada valor de cada eixo deixaria
// ---------------------------------------------------------------------------

/**
 * Um valor possível de um eixo, com o que ele devolveria.
 *
 * `valor_min`/`valor_max` só vêm no eixo de faixa de valor, e existem para a
 * tela REENVIAR os cortes em vez de manter uma cópia deles. Os limites do
 * warehouse e os da tela discordarem seria um bug invisível: a contagem
 * prometeria 906 e o filtro devolveria outro número.
 */
export type ValorDeFaceta = {
  valor: string;
  rotulo?: string;
  registros: number;
  emendas: number;
  valor_destinado: ValorApi;
  valor_min?: number | null;
  valor_max?: number | null;
};

export type EixoDeFaceta = {
  eixo: string;
  rotulo: string;
  valores: ValorDeFaceta[];
};

export type RespostaFacetas = { eixos: EixoDeFaceta[] };

/**
 * Rótulos em português dos valores que o warehouse guarda em snake_case ou
 * caixa alta. Ficam na tela, e não no motor, porque são apresentação — o
 * motor devolve o valor cru, que é o que volta como filtro.
 */
export const ROTULO_DE_VALOR: Record<string, Record<string, string>> = {
  desembolso: {
    com_desembolso: "Com desembolso",
    sem_desembolso: "Convênio sem desembolso",
    sem_convenio: "Sem convênio",
  },
  abrangencia: {
    municipal: "Municipal",
    sede_municipal: "Entidade sediada no município",
    estadual: "Estadual",
    regional: "Regional",
    em_revisao: "Em revisão",
  },
  natureza: {
    publico_municipal: "Poder público municipal",
    publico_estadual: "Poder público estadual",
    consorcio_publico: "Consórcio público",
    privado_cooperativo: "Cooperativa",
    privado_hospitalar: "Hospital",
    privado_filantropico: "Entidade filantrópica",
    privado_associativo: "Associação",
    privado: "Entidade privada",
    em_revisao: "Em revisão",
  },
  tipo_parlamentar: {
    INDIVIDUAL: "Individual",
    BANCADA: "Bancada",
    COMISSAO: "Comissão",
    "RELATOR GERAL": "Relator geral",
    "SEM TIPO": "Sem tipo no cadastro",
  },
  impositiva: { true: "Impositiva", false: "Não impositiva" },
};

/** Rótulo de um valor de faceta, com os fallbacks certos por eixo. */
export function rotuloDeValor(eixo: string, valor: string, cru?: string): string {
  if (cru) return cru;
  const mapa = ROTULO_DE_VALOR[eixo];
  if (mapa?.[valor]) return mapa[valor];
  if (eixo === "partido") return rotuloPartido(valor || null);
  // Vazio é um ESTADO do dado, não uma linha a esconder: o convênio pode
  // existir sem situação cadastrada — acontece na carga do RS.
  if (!valor) return "Não informado";
  return valor;
}

/**
 * "por onde esta linha entrou" — rótulo curto do campo que casou o termo.
 *
 * Usado nas linhas cuja leitura NÃO é a dominante do resultado: buscar
 * "pimenta" devolve 402 registros pelo parlamentar e 1 pelo objeto da
 * proposta (uma ponte sobre um arroio homônimo, de outro autor) — e é essa 1
 * que precisa da etiqueta, senão passa por emenda da candidatura.
 */
export const CASOU_POR_ROTULO: Record<string, string> = {
  municipio_proponente: "pelo município",
  nome_proponente: "pelo proponente",
  nome_parlamentar: "pelo parlamentar",
  objeto_proposta: "pelo objeto da proposta",
  id_proposta: "por código da proposta",
  numero_convenio: "por número do convênio",
  numero_emenda: "pelo número da emenda",
  chave_emenda: "pela chave da emenda",
  numero_proposta: "pelo número da proposta",
  identificador_proponente: "pelo CNPJ do proponente",
  cod_municipio_ibge: "pelo código IBGE",
  codigo_programa_emenda: "pelo código do programa",
  registro_id: "pelo identificador do registro",
};

/**
 * A leitura dominante de um resultado: a de maior contagem. As linhas que só
 * entraram por OUTRA leitura ganham etiqueta; marcar também as centenas da
 * leitura principal seria ruído repetido em toda linha.
 */
export function campoDominante(
  interpretacoes: InterpretacaoTermo[],
): string | null {
  if (interpretacoes.length < 2) return null;
  return interpretacoes.reduce((maior, item) =>
    item.total > maior.total ? item : maior,
  ).campo;
}

// ---------------------------------------------------------------------------
// Filtros ativos
// ---------------------------------------------------------------------------

export type FiltroAtivo = {
  /** Chave do campo em FiltrosBusca, para o botão de remover saber o que zerar. */
  campo: keyof FiltrosBusca | "valor";
  eixo: string;
  rotuloEixo: string;
  rotuloValor: string;
};

/**
 * Os filtros ativos, prontos para virar fichas removíveis.
 *
 * A janela temporal fica de fora: ela SEMPRE tem valor, e listá-la como
 * "filtro ativo" faria a tela nascer com uma ficha que não dá para remover.
 * Ela tem seu próprio seletor, visível o tempo todo.
 *
 * Faixa de valor sai como UMA ficha, e não duas: `valorMin` e `valorMax` são
 * as duas pontas de uma escolha só, e remover metade de uma faixa deixaria um
 * filtro que o usuário não pediu.
 */
export function filtrosAtivosDetalhados(
  filtros: FiltrosBusca,
  faixas: ValorDeFaceta[] = [],
): FiltroAtivo[] {
  const ativos: FiltroAtivo[] = [];
  const juntar = (
    campo: keyof FiltrosBusca,
    eixo: string,
    rotuloEixo: string,
    valor: string | null,
  ) => {
    if (!valor) return;
    ativos.push({
      campo,
      eixo,
      rotuloEixo,
      rotuloValor: rotuloDeValor(eixo, valor),
    });
  };
  juntar("desembolso", "desembolso", "Desembolso", filtros.desembolso);
  juntar(
    "tipoParlamentar",
    "tipo_parlamentar",
    "Tipo de autoria",
    filtros.tipoParlamentar,
  );
  juntar("abrangencia", "abrangencia", "Abrangência", filtros.abrangencia);
  juntar("natureza", "natureza", "Natureza do proponente", filtros.natureza);
  juntar("partido", "partido", "Partido", filtros.partido);
  juntar(
    "situacaoProposta",
    "situacao_proposta",
    "Situação da proposta",
    filtros.situacaoProposta,
  );
  juntar(
    "situacaoConvenio",
    "situacao_convenio",
    "Situação do convênio",
    filtros.situacaoConvenio,
  );
  juntar("ibgeCode", "municipio", "Município", filtros.ibgeCode);
  if (filtros.valorMin !== null || filtros.valorMax !== null) {
    const faixa = faixas.find(
      (item) =>
        (item.valor_min ?? null) === filtros.valorMin &&
        (item.valor_max ?? null) === filtros.valorMax,
    );
    ativos.push({
      campo: "valor",
      eixo: "valor",
      rotuloEixo: "Faixa de valor",
      rotuloValor:
        faixa?.rotulo ??
        `${filtros.valorMin === null ? "até" : moeda(filtros.valorMin)}${
          filtros.valorMin !== null && filtros.valorMax !== null ? " a " : " "
        }${filtros.valorMax === null ? "ou mais" : moeda(filtros.valorMax)}`,
    });
  }
  return ativos;
}

/**
 * A mudança que zera um filtro ativo.
 *
 * A faixa de valor zera as DUAS pontas juntas: remover só `valorMax` deixaria
 * um "a partir de R$ 500 mil" que o usuário nunca pediu.
 */
export function removerFiltro(campo: FiltroAtivo["campo"]): Partial<FiltrosBusca> {
  if (campo === "valor") return { valorMin: null, valorMax: null };
  return { [campo]: null } as Partial<FiltrosBusca>;
}

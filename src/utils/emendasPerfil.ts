import { createCsv, type CsvCell } from "./csv.ts";
import { type ValorApi, paraNumero } from "./emendasBusca.ts";

/**
 * Análise genérica de emendas por parlamentar: contrato, rótulos e as
 * leituras editoriais que a tela faz sobre o que a API devolve.
 *
 * Módulo PURO — nada de `auth/api`, nada de `campanha.ts`. Isso é o que
 * permite à suíte de `scripts/tests/` provar duas regras que importam:
 *
 * 1. **Nada aqui conhece nome, partido ou número de ninguém.** O perfil é
 *    o de QUALQUER slug que o warehouse tenha; a identidade da candidatura
 *    não entra neste módulo nem nos componentes que o consomem.
 * 2. **A conclusão automática é neutra.** Ela compara números com a média
 *    do recorte e descreve — nunca qualifica. Palavras como "melhor",
 *    "pior", "bom" e "ruim" são proibidas e testadas.
 *
 * NENHUM número é calculado aqui além de comparações (>, <, =). Quem soma,
 * rateia e ranqueia é o warehouse.
 */

// ---------------------------------------------------------------------------
// Recorte
// ---------------------------------------------------------------------------

export type Metrica = "assinado" | "cadastrado";
export type Ordenacao = "valor" | "execucao" | "propostas" | "municipios";

export type RecortePerfil = {
  anoMin: number | null;
  anoMax: number | null;
  uf: string | null;
  /** "todos", "individual", "coletiva" ou um tipo_parlamentar do warehouse. */
  tipoAutoria: string;
  metrica: Metrica;
};

export const RECORTE_PADRAO: RecortePerfil = {
  anoMin: null,
  anoMax: null,
  uf: null,
  tipoAutoria: "todos",
  metrica: "assinado",
};

/** Os MESMOS parâmetros para toda rota: ranking, perfil e comparação. */
export function montarQueryRecorte(
  recorte: RecortePerfil,
  extras: Record<string, string | number | null | undefined> = {},
): string {
  const partes = new URLSearchParams();
  if (recorte.anoMin !== null) partes.set("ano_min", String(recorte.anoMin));
  if (recorte.anoMax !== null) partes.set("ano_max", String(recorte.anoMax));
  if (recorte.uf) partes.set("uf", recorte.uf);
  partes.set("tipo_autoria", recorte.tipoAutoria || "todos");
  partes.set("metrica", recorte.metrica);
  for (const [chave, valor] of Object.entries(extras)) {
    if (valor === null || valor === undefined || valor === "") continue;
    partes.set(chave, String(valor));
  }
  return partes.toString();
}

// ---------------------------------------------------------------------------
// Rota
// ---------------------------------------------------------------------------

export const PREFIXO_ROTA_PERFIL = "/emendas/parlamentar/";
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugValido(slug: string): boolean {
  return slug.length > 0 && slug.length <= 120 && SLUG.test(slug);
}

/** `/emendas/parlamentar/{slug}` -> slug; qualquer outra coisa -> null. */
export function slugDaRota(pathname: string): string | null {
  if (!pathname.startsWith(PREFIXO_ROTA_PERFIL)) return null;
  const resto = pathname.slice(PREFIXO_ROTA_PERFIL.length).replace(/\/+$/, "");
  const slug = decodeURIComponent(resto.split("/")[0] ?? "");
  return slugValido(slug) ? slug : null;
}

export function rotaDoPerfil(slug: string): string {
  return `${PREFIXO_ROTA_PERFIL}${encodeURIComponent(slug)}`;
}

export const ROTA_RANKING = "/emendas";

// ---------------------------------------------------------------------------
// Contrato da API
// ---------------------------------------------------------------------------

export type Criterios = {
  ano_min: number | null;
  ano_max: number | null;
  uf: string | null;
  tipo_autoria: string;
  metrica: Metrica;
  coluna_da_metrica: string;
  regra_execucao: string;
  criterio_rateio: string;
};

export type Fonte = {
  sistema: string;
  run_id: string | null;
  construido_em: string | null;
  data_carga: string | null;
};

export type TotaisParlamentar = {
  parlamentar_slug: string;
  nome_parlamentar: string | null;
  tipo_parlamentar: string | null;
  partido: string | null;
  origem_do_partido: string | null;
  uf_proponente: string | null;
  registros: number;
  emendas: number;
  propostas: number;
  municipios: number;
  municipios_com_registro: number;
  valor_cadastrado: ValorApi;
  valor_assinado: ValorApi;
  valor_base: ValorApi;
  desembolso_atribuido: ValorApi;
  registros_zero_confirmado: number;
  registros_cadastrado_invalido: number;
  registros_rateio_estimado: number;
  registros_sem_convenio: number;
  registros_sem_desembolso: number;
  primeiro_ano: number | null;
  ultimo_ano: number | null;
  percentual_execucao: number | null;
};

export type ItemRanking = TotaisParlamentar & { posicao: number };

export type Medias = {
  parlamentares: number;
  valor_cadastrado: ValorApi;
  valor_assinado: ValorApi;
  valor_base: ValorApi;
  mediana_valor_base: ValorApi;
  desembolso_atribuido: ValorApi;
  percentual_execucao: number | null;
  mediana_percentual_execucao: number | null;
  propostas: number | null;
  municipios: number | null;
};

export type RespostaRanking = {
  items: ItemRanking[];
  total: number;
  offset: number;
  limit: number;
  ordenar: Ordenacao;
  order: "asc" | "desc";
  medias: Medias;
  criterios: Criterios;
};

export type Posicao = { posicao: number; total: number; ordenar: Ordenacao };

export type ResumoParlamentar = {
  parlamentar: {
    slug: string;
    nome: string | null;
    tipo: string | null;
    partido: string | null;
    origem_do_partido: string | null;
    uf: string | null;
    primeiro_ano_no_banco: number | null;
    ultimo_ano_no_banco: number | null;
    registros_no_banco: number;
  };
  sem_dados_no_periodo: boolean;
  totais: TotaisParlamentar | null;
  posicoes: { geral: Posicao | null; individuais: Posicao | null };
  medias: Medias;
  criterios: Criterios;
  fonte: Fonte;
};

export type FiltrosDisponiveis = {
  partidos: { partido: string; parlamentares: number; registros: number }[];
  tipos_parlamentar: { tipo_parlamentar: string; parlamentares: number; registros: number }[];
  ufs: { uf: string; registros: number }[];
  anos: { min: number | null; max: number | null };
  registros_sem_autor: { registros: number; valor_base: ValorApi };
  metricas: Metrica[];
  ordenacoes: Ordenacao[];
  tipos_autoria: string[];
  abrangencias: string[];
  criterios: Criterios;
  fonte: Fonte;
};

export type MunicipioPerfil = {
  abrangencia_territorial: string;
  cod_municipio_ibge: string;
  municipio_proponente: string;
  proponentes: string | null;
  registros: number;
  emendas: number;
  propostas: number;
  valor_cadastrado: ValorApi;
  valor_assinado: ValorApi;
  valor_base: ValorApi;
  desembolso_atribuido: ValorApi;
  registros_zero_confirmado: number;
  registros_sem_convenio: number;
  registros_sem_desembolso: number;
  percentual_execucao: number | null;
  posicao: number | null;
};

export type TotalAbrangencia = {
  abrangencia_territorial: string;
  registros: number;
  municipios: number;
  valor_cadastrado: ValorApi;
  valor_assinado: ValorApi;
  valor_base: ValorApi;
  desembolso_atribuido: ValorApi;
};

export type RespostaMunicipios = {
  municipais: MunicipioPerfil[];
  outros: Record<string, MunicipioPerfil[]>;
  por_abrangencia: TotalAbrangencia[];
  criterio: string;
  criterios: Criterios;
};

export type AnoPerfil = {
  ano_emenda: number;
  registros: number;
  emendas: number;
  propostas: number;
  municipios: number;
  valor_cadastrado: ValorApi;
  valor_assinado: ValorApi;
  valor_base: ValorApi;
  desembolso_atribuido: ValorApi;
  percentual_execucao: number | null;
};

export type RespostaEvolucao = { anos: AnoPerfil[]; criterios: Criterios };

export type LinhaProposta = {
  registro_id: string;
  ano_emenda: number | null;
  id_proposta: string;
  numero_proposta: string | null;
  chave_emenda: string;
  numero_emenda: string | null;
  impositiva: boolean | null;
  cod_municipio_ibge: string | null;
  municipio_proponente: string | null;
  uf_proponente: string | null;
  nome_proponente: string | null;
  natureza_proponente: string | null;
  abrangencia_territorial: string | null;
  valor_cadastrado: ValorApi;
  valor_cadastrado_invalido: boolean | null;
  valor_assinado: ValorApi;
  valor_base: ValorApi;
  valor_zero_confirmado: boolean | null;
  desembolso_atribuido: ValorApi;
  percentual_execucao: number | null;
  estado_desembolso: "com_desembolso" | "sem_desembolso" | "sem_convenio";
  rateio_estimado: boolean;
  situacao_proposta: string | null;
  numero_convenio: string | null;
  situacao_convenio: string | null;
  objeto_proposta: string | null;
  tipo_parlamentar: string | null;
};

export type RespostaPropostas = {
  items: LinhaProposta[];
  total: number;
  offset: number;
  limit: number;
  teto_exportacao: number;
  situacoes_convenio: { situacao: string; registros: number }[];
  criterios: Criterios;
};

export type BlocoAutoria = {
  tipo_parlamentar: string;
  nome_parlamentar?: string | null;
  parlamentar_slug?: string;
  registros: number;
  emendas: number;
  propostas: number;
  municipios: number;
  valor_cadastrado: ValorApi;
  valor_assinado: ValorApi;
  valor_base: ValorApi;
  desembolso_atribuido: ValorApi;
  percentual_execucao: number | null;
};

export type RespostaAutoria = {
  autoria_direta: BlocoAutoria[];
  coletivas_nas_mesmas_propostas: BlocoAutoria[];
  apoio_identificavel: boolean;
  limitacao: string;
  criterios: Criterios;
};

export type RespostaComparacao = {
  a: ResumoParlamentar;
  b: ResumoParlamentar;
  criterios: Criterios;
};

// ---------------------------------------------------------------------------
// Rótulos e tooltips — as DEFINIÇÕES de cada medida, escritas uma vez
// ---------------------------------------------------------------------------

export const ROTULO_METRICA: Record<Metrica, string> = {
  assinado: "Valor das emendas assinadas",
  cadastrado: "Valor cadastrado nas propostas",
};

export const ROTULO_ORDENACAO: Record<Ordenacao, string> = {
  valor: "Valor",
  execucao: "Percentual de execução",
  propostas: "Propostas",
  municipios: "Municípios alcançados",
};

export const ROTULO_TIPO_AUTORIA: Record<string, string> = {
  todos: "Todos os tipos",
  individual: "Autoria individual",
  coletiva: "Coletivas (comissão, bancada, relator)",
};

export const ROTULO_TIPO_PARLAMENTAR: Record<string, string> = {
  INDIVIDUAL: "Parlamentar individual",
  COMISSAO: "Comissão",
  BANCADA: "Bancada",
  "RELATOR GERAL": "Relator geral",
  "SEM TIPO": "Sem tipo informado",
};

export const ROTULO_ABRANGENCIA: Record<string, string> = {
  municipal: "Municipais",
  sede_municipal: "Sede municipal (entidade sediada no município)",
  regional: "Regionais",
  estadual: "Estaduais",
  em_revisao: "Em revisão territorial",
};

export const ROTULO_PARTIDO_SEM_LEGENDA: Record<string, string> = {
  "SEM PARTIDO ATRIBUIVEL": "Sem partido atribuível",
  "NAO IDENTIFICADO": "Não identificado",
};

export function rotuloTipo(tipo: string | null | undefined): string {
  if (!tipo) return "Tipo não informado";
  return ROTULO_TIPO_PARLAMENTAR[tipo] ?? tipo;
}

export function rotuloPartidoPerfil(partido: string | null | undefined): string {
  if (!partido) return "Sem partido no cadastro";
  return ROTULO_PARTIDO_SEM_LEGENDA[partido] ?? partido;
}

export function rotuloAbrangencia(abrangencia: string | null | undefined): string {
  if (!abrangencia) return "Não classificada";
  return ROTULO_ABRANGENCIA[abrangencia] ?? abrangencia;
}

/** Texto de cada indicador. Nenhum card fica sem dizer o que mede. */
export const DEFINICOES = {
  valor_cadastrado:
    "Parcela da emenda registrada nas propostas vinculadas ao parlamentar " +
    "(campo de valor da emenda na proposta). É uma medida de cadastro, e pode " +
    "diferir do valor assinado.",
  valor_assinado:
    "Valor existente no campo de assinatura da emenda. Fica separado do valor " +
    "cadastrado nas propostas — os dois nunca são somados.",
  desembolso_atribuido:
    "Parte do desembolso do convênio atribuída proporcionalmente à participação " +
    "da emenda na proposta. Desembolso é a saída do cofre federal — não é " +
    "pagamento na ponta. Sem convênio ou sem desembolso registrado, fica em " +
    "branco, nunca em zero.",
  percentual_execucao:
    "Desembolso atribuído dividido pelo valor correspondente da emenda (na " +
    "métrica escolhida). Sem denominador, não há percentual.",
  propostas: "Propostas distintas alcançadas por emendas do parlamentar no recorte.",
  emendas:
    "Emendas identificadas pela chave (programa + número). Uma emenda pode " +
    "alcançar mais de uma proposta.",
  municipios:
    "Municípios cujo proponente é o poder público municipal. Registros " +
    "regionais, estaduais ou em revisão não entram nesta contagem.",
  posicao_geral:
    "Posição no ranking de todos os autores do recorte (individuais e " +
    "coletivos), pelo critério de ordenação escolhido.",
  posicao_individuais:
    "Posição só entre parlamentares individuais do recorte, pelo mesmo critério.",
} as const;

// ---------------------------------------------------------------------------
// Leituras editoriais
// ---------------------------------------------------------------------------

/** Ausência de taxa é travessão, nunca 0%. */
const PERCENTUAL = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});

export function percentualPerfil(valor: number | null | undefined): string {
  return valor === null || valor === undefined || Number.isNaN(valor)
    ? "—"
    : PERCENTUAL.format(valor);
}

export function rotuloPeriodo(
  criterios: Pick<Criterios, "ano_min" | "ano_max">,
  anos?: { min: number | null; max: number | null } | null,
): string {
  const inicio = criterios.ano_min ?? anos?.min ?? null;
  const fim = criterios.ano_max ?? anos?.max ?? null;
  if (inicio === null && fim === null) return "Série completa";
  if (inicio !== null && fim !== null) return inicio === fim ? String(inicio) : `${inicio} a ${fim}`;
  if (inicio !== null) return `Desde ${inicio}`;
  return `Até ${fim}`;
}

type Comparado = "acima" | "abaixo" | "na" | null;

function comparar(valor: ValorApi | undefined, media: ValorApi | undefined): Comparado {
  const v = paraNumero(valor ?? null);
  const m = paraNumero(media ?? null);
  if (v === null || m === null) return null;
  if (Math.abs(v - m) <= Math.max(Math.abs(m) * 0.005, 1e-9)) return "na";
  return v > m ? "acima" : "abaixo";
}

/**
 * A conclusão automática do perfil — descritiva, contra a média do recorte.
 *
 * Só há duas medidas na frase, e as duas são as que o pedido definiu: o
 * valor da métrica escolhida e o percentual de execução. "Acima", "abaixo"
 * e "na média" são as únicas palavras de comparação; ausência de execução
 * é dita como ausência.
 */
export function conclusaoDoPerfil(resumo: ResumoParlamentar): string {
  const rotuloValor = ROTULO_METRICA[resumo.criterios.metrica].toLowerCase();
  if (resumo.sem_dados_no_periodo || !resumo.totais) {
    return "Não há registros deste parlamentar no recorte selecionado.";
  }
  const valor = comparar(resumo.totais.valor_base, resumo.medias.valor_base);
  const execucao =
    resumo.totais.percentual_execucao === null
      ? null
      : comparar(resumo.totais.percentual_execucao, resumo.medias.percentual_execucao);
  const sujeito =
    resumo.parlamentar.tipo === "INDIVIDUAL" ? "O parlamentar" : "O autor coletivo";

  const parteValor =
    valor === null
      ? `não tem ${rotuloValor} comparável no recorte`
      : `está ${valor === "na" ? "na média" : `${valor} da média`} em ${rotuloValor}`;
  const parteExecucao =
    execucao === null
      ? "não tem percentual de execução apurado no período"
      : `${execucao === "na" ? "na média" : `${execucao} da média`} no percentual de execução`;

  const conector =
    valor !== null && execucao !== null && valor !== execucao ? ", mas " : " e ";
  return `${sujeito} ${parteValor}${conector}${parteExecucao}.`;
}

/** A conclusão da comparação — quem tem mais em cada medida, e só isso. */
export function conclusaoDaComparacao(comparacao: RespostaComparacao): string {
  const { a, b } = comparacao;
  const nomeA = a.parlamentar.nome ?? a.parlamentar.slug;
  const nomeB = b.parlamentar.nome ?? b.parlamentar.slug;
  const rotuloValor = ROTULO_METRICA[comparacao.criterios.metrica].toLowerCase();
  if (!a.totais || !b.totais) {
    const faltando = [!a.totais ? nomeA : null, !b.totais ? nomeB : null]
      .filter(Boolean)
      .join(" e ");
    return `${faltando} não tem registros no recorte selecionado; a comparação exige dados dos dois lados.`;
  }
  const valor = comparar(a.totais.valor_base, b.totais.valor_base);
  const execucao =
    a.totais.percentual_execucao === null || b.totais.percentual_execucao === null
      ? null
      : comparar(a.totais.percentual_execucao, b.totais.percentual_execucao);

  const quemValor = valor === "acima" ? nomeA : valor === "abaixo" ? nomeB : null;
  const quemExecucao =
    execucao === "acima" ? nomeA : execucao === "abaixo" ? nomeB : null;

  const parteValor =
    valor === null
      ? `Não há ${rotuloValor} comparável entre os dois`
      : quemValor === null
        ? `Os dois têm o mesmo ${rotuloValor}`
        : `${quemValor} possui maior ${rotuloValor}`;
  const parteExecucao =
    execucao === null
      ? "o percentual de execução não está apurado para pelo menos um dos dois"
      : quemExecucao === null
        ? "os dois apresentam o mesmo percentual de execução"
        : `${quemExecucao} apresenta maior percentual de execução`;
  const conector =
    quemValor !== null && quemExecucao !== null && quemValor !== quemExecucao
      ? ", enquanto "
      : ", e ";
  return `${parteValor}${conector}${parteExecucao}.`;
}

/** Palavras que a conclusão NUNCA pode conter — testadas. */
export const PALAVRAS_PROIBIDAS_NA_CONCLUSAO = [
  "melhor",
  "pior",
  "bom",
  "ruim",
  "eficiente",
  "ineficiente",
  "fracasso",
  "sucesso",
  "campeão",
  "lanterna",
];

// ---------------------------------------------------------------------------
// CSV das propostas
// ---------------------------------------------------------------------------

export const COLUNAS_PROPOSTAS = [
  "Ano da emenda",
  "Número da proposta",
  "Código da proposta",
  "Número da emenda",
  "Chave da emenda",
  "Município",
  "Código IBGE",
  "Proponente",
  "Abrangência territorial",
  "Valor cadastrado nas propostas",
  "Valor da emenda assinada",
  "Desembolso atribuído",
  "Percentual de execução",
  "Estado do desembolso",
  "Rateio estimado",
  "Situação da proposta",
  "Número do convênio",
  "Situação do convênio",
  "Objeto da proposta",
] as const;

function celulaValor(valor: ValorApi | undefined): CsvCell {
  const numero = paraNumero(valor ?? null);
  return numero === null ? "" : numero.toFixed(2).replace(".", ",");
}

const ESTADO_DESEMBOLSO_CSV: Record<LinhaProposta["estado_desembolso"], string> = {
  com_desembolso: "com desembolso",
  sem_desembolso: "convênio sem desembolso registrado",
  sem_convenio: "proposta sem convênio",
};

export function csvDasPropostas(linhas: LinhaProposta[]): string {
  return createCsv(
    [...COLUNAS_PROPOSTAS],
    linhas.map((linha) => [
      linha.ano_emenda ?? "",
      linha.numero_proposta ?? "",
      linha.id_proposta,
      linha.numero_emenda ?? "",
      linha.chave_emenda,
      linha.municipio_proponente ?? "",
      linha.cod_municipio_ibge ?? "",
      linha.nome_proponente ?? "",
      rotuloAbrangencia(linha.abrangencia_territorial),
      linha.valor_cadastrado_invalido ? "" : celulaValor(linha.valor_cadastrado),
      celulaValor(linha.valor_assinado),
      celulaValor(linha.desembolso_atribuido),
      linha.percentual_execucao === null
        ? ""
        : (100 * linha.percentual_execucao).toFixed(1).replace(".", ","),
      ESTADO_DESEMBOLSO_CSV[linha.estado_desembolso] ?? linha.estado_desembolso,
      linha.rateio_estimado ? "sim" : "não",
      linha.situacao_proposta ?? "",
      linha.numero_convenio ?? "",
      linha.situacao_convenio ?? "",
      linha.objeto_proposta ?? "",
    ]),
  );
}

export function nomeDoArquivoCsvPerfil(
  slug: string,
  recorte: RecortePerfil,
  data = new Date(),
): string {
  const dia = data.toISOString().slice(0, 10);
  const periodo = [recorte.anoMin ?? "inicio", recorte.anoMax ?? "fim"].join("-");
  return `propostas_${slug}_${recorte.metrica}_${periodo}_${dia}.csv`;
}

/** Ordena a lista de municípios pelo critério da tela, sem recalcular nada. */
export function ordenarMunicipios(
  municipios: MunicipioPerfil[],
  criterio: "valor" | "execucao" | "propostas" | "desembolso",
): MunicipioPerfil[] {
  const chave = (item: MunicipioPerfil): number | null =>
    criterio === "valor"
      ? paraNumero(item.valor_base)
      : criterio === "desembolso"
        ? paraNumero(item.desembolso_atribuido)
        : criterio === "propostas"
          ? item.propostas
          : item.percentual_execucao;
  return [...municipios].sort((a, b) => {
    const va = chave(a);
    const vb = chave(b);
    if (va === null && vb === null) return a.municipio_proponente.localeCompare(b.municipio_proponente);
    if (va === null) return 1;
    if (vb === null) return -1;
    return vb - va;
  });
}

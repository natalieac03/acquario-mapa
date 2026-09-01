import type { CandidateDataset, ElectorateIndex } from "./candidate";
import type { ElectionDataset } from "./elections";
import type { MunicipalityProfile } from "./electorate";
import type { PollingPlacesDataset, PollingVotesDataset } from "./pollingPlaces";
import type { CampaignRegistration } from "./registrations";
import type { PartySpectrumRegistry, SpectrumSourceContest } from "./spectrum";
import type { PartySpectrumIndex } from "../utils/spectrum";

/**
 * CONTRATO DE RETORNO DO MOTOR DE CONSULTAS DO AGENTE.
 *
 * Toda ferramenta devolve a MESMA forma: dados, total disponível, fonte com o
 * recorte temporal e avisos. Valor sem dado é `null`, JAMAIS 0; linhas sem
 * dado e truncamento sempre aparecem em `avisos`.
 */

export type OrdemFerramenta = "maiores" | "menores";

/** Procedência e recorte temporal do número devolvido. */
export type FonteFerramenta = {
  descricao: string;
  /** Ano de referência do indicador (Censo 2022, eleitorado 2026, ...). */
  ano?: number;
  /** Rótulo do pleito ("2022 · Governador · 2º turno"). */
  pleito?: string;
  /** Onda do survey de especialistas usada para as notas dos partidos. */
  ondaSurvey?: number;
  url?: string;
};

export type RespostaFerramentaOk<T> = {
  ok: true;
  /** Identificador do formato das linhas ("ranking_indicador", ...). */
  tipo: string;
  dados: T[];
  /** Linhas disponíveis ANTES do truncamento; `dados.length` pode ser menor. */
  total: number;
  fonte: FonteFerramenta;
  avisos: string[];
  /** Agregado do recorte (índice estadual, contagens, supressões). */
  resumo?: Record<string, unknown>;
};

export type RespostaFerramentaErro = {
  ok: false;
  motivo: string;
};

export type RespostaFerramenta<T = Record<string, unknown>> =
  | RespostaFerramentaOk<T>
  | RespostaFerramentaErro;

export type ArgumentosFerramenta = Record<string, unknown>;

/* --------------------------------------------------------------------------
 * Emendas parlamentares: contrato entre o painel e o motor de consultas.
 *
 * Diferente de todo o resto do agente, emenda NÃO está em src/data: mora no
 * warehouse DuckDB, atrás da API autenticada. Por isso a consulta entra como
 * CARREGADOR INJETADO, no mesmo desenho de `carregarLocais` — o motor não
 * pode importar `src/auth/api.ts`, que lê `import.meta.env` e só existe no
 * navegador. Sem carregador (teste, script, Node), a ferramenta responde com
 * aviso de pendência, nunca com zero e nunca com erro.
 *
 * Os nomes dos campos são os da API, em snake_case, de propósito: renomear no
 * meio do caminho criaria um segundo vocabulário para os mesmos números.
 * ------------------------------------------------------------------------ */

/** Valores monetários chegam como número ou string, conforme o serializador. */
export type ValorApi = number | string | null;

export type ExecucaoEmendasApi = {
  valor_destinado: ValorApi;
  valor_desembolsado_uniao: ValorApi;
  quantidade_registros: number | null;
  quantidade_emendas_distintas: number | null;
  quantidade_propostas: number | null;
  primeiro_ano: number | null;
  ultimo_ano: number | null;
  municipios_alcancados: number | null;
  municipios_sem_desembolso: number | null;
  /** Regra de rateio do desembolso, declarada pela API. */
  criterio_rateio: string;
};

export type MunicipioEmendasApi = {
  cod_municipio_ibge: string;
  municipio_proponente: string;
  quantidade_emendas: number | null;
  valor_emendas: ValorApi;
  valor_destinado_municipal?: ValorApi;
  valor_supramunicipal_excluido?: ValorApi;
  categoria_cartografica?: string;
  sem_desembolso_registrado?: boolean;
  primeiro_ano?: number | null;
  ultimo_ano?: number | null;
};

export type ParlamentarEmendasApi = {
  nome_parlamentar: string | null;
  tipo_parlamentar: string;
  partido: string;
  origem_do_partido?: string;
  quantidade_emendas: number | null;
  valor_emendas: ValorApi;
};

export type ConsultaEmendas =
  | { recorte: "execucao"; parlamentar: string; anoMinimo: number; anoMaximo?: number }
  | { recorte: "municipios"; parlamentar: string; anoMinimo: number; anoMaximo?: number }
  | { recorte: "parlamentares"; anoMinimo: number; anoMaximo?: number };

export type RespostaEmendasApi =
  | { recorte: "execucao"; execucao: ExecucaoEmendasApi }
  | { recorte: "municipios"; municipios: MunicipioEmendasApi[]; total: number }
  | { recorte: "parlamentares"; parlamentares: ParlamentarEmendasApi[]; total: number };

/**
 * Lança quando a consulta falha. Engolir o erro e devolver lista vazia faria
 * "não consegui perguntar" virar "não há emenda" — a confusão que a regra 3
 * do prompt existe para impedir.
 */
export type CarregadorEmendas = (
  consulta: ConsultaEmendas,
) => Promise<RespostaEmendasApi>;

/** Subconjunto de JSON Schema draft-07 que o validador próprio entende. */
export type EsquemaJson = {
  type?: string;
  description?: string;
  enum?: unknown[];
  properties?: Record<string, EsquemaJson>;
  required?: string[];
  additionalProperties?: boolean;
  items?: EsquemaJson;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
};

export type DefinicaoFerramenta = {
  name: string;
  description: string;
  parameters: EsquemaJson;
};

export type ContratoFerramentas = {
  schemaVersion: number;
  description?: string;
  tools: DefinicaoFerramenta[];
};

/**
 * Tudo que as ferramentas precisam para calcular, nos formatos que alimentam o
 * mapa. Os carregadores submunicipais são injetados por serem assíncronos e
 * sob demanda: fora do navegador (testes) a ferramenta avisa a pendência.
 */
export type ContextoAgente = {
  municipios: MunicipalityProfile[];
  eleitoradoEstadual: number;
  anoEleitorado: number;
  fonteEleitorado: string;
  eleicoes: ElectionDataset;
  registroPartidos: PartySpectrumRegistry;
  indicePartidos: PartySpectrumIndex;
  /** Pleitos do espectro, do mais recente para o mais antigo. */
  pleitos: SpectrumSourceContest[];
  /**
   * Trajetória da candidatura em foco (snapshot da aba da candidata). `null` = o
   * painel não entregou o arquivo, o que difere de "trajetória pendente".
   */
  trajetoriaCandidata: CandidateDataset | null;
  /**
   * ibge -> eleitorado apto (`buildElectorateIndex`). `null` enquanto o
   * snapshot for placeholder: sem ele não há "votos por 1.000 eleitores".
   */
  indiceEleitorado: ElectorateIndex;
  cadastros: CampaignRegistration[];
  cadastrosMetadados: {
    modo: string;
    dataReferencia: string;
    limiarPrivacidade: number;
    aviso?: string;
  } | null;
  carregarLocais?: (uf?: string) => Promise<PollingPlacesDataset | null>;
  carregarVotosPorLocal?: (
    idPleito: string,
  ) => Promise<PollingVotesDataset | null>;
  /** Consulta de emendas no warehouse; ausente fora do navegador. */
  carregarEmendas?: CarregadorEmendas;
};

/* --------------------------------------------------------------------------
 * Conversa: tipos da camada de chat (hook useDataAgent + interface).
 * ------------------------------------------------------------------------ */

export type ChamadaFerramentaModelo = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

/** Formato de mensagem trocado com o relé /agent/chat (estilo OpenAI). */
export type MensagemAgente = {
  role: "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: ChamadaFerramentaModelo[] | null;
  tool_call_id?: string | null;
};

/** O que a interface exibe, sem o vaivém de ferramentas. */
export type MensagemChat = {
  autor: "usuario" | "agente";
  texto: string;
  /**
   * Ferramentas consultadas para produzir a resposta. Registradas para
   * depuração, mas NÃO desenhadas na conversa.
   */
  ferramentas: string[];
};

export type StatusAgente = {
  carregando: boolean;
  disponivel?: boolean;
  modelo?: string | null;
  motivo?: string;
};

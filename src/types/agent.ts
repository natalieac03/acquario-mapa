/**
 * Contrato de retorno do motor de consultas do agente e tipos da conversa.
 * - Toda ferramenta devolve a MESMA forma: dados, total disponível ANTES do
 *   truncamento, fonte com o recorte temporal (ano, pleito, onda do survey) e
 *   avisos. Valor sem dado é `null`, JAMAIS 0; linhas sem dado e truncamento
 *   sempre aparecem em `avisos`. EsquemaJson: o subconjunto do draft-07 aceito.
 * - ContextoAgente traz o que as ferramentas usam, nos formatos que alimentam o
 *   mapa; pleitos vêm do mais recente ao mais antigo. Carregadores submunicipais
 *   são injetados (assíncronos, sob demanda): fora do navegador a ferramenta avisa
 *   a pendência. trajetoriaCandidata null = o painel não entregou o arquivo (não é
 *   "pendente"); sem índice de eleitorado não há "votos por 1.000 eleitores". No
 *   modo "api", cadastrosResumo (já com k-anonimato) substitui os registros.
 * - MensagemAgente segue o relé /agent/chat (estilo OpenAI). MensagemChat é o que
 *   a interface exibe: as ferramentas usadas ficam para depuração, não desenhadas.
 */
import type { CandidateDataset, ElectorateIndex } from "./candidate/index.ts";
import type { ElectionDataset } from "./elections";
import type { MunicipalityProfile } from "./electorate";
import type { PollingPlacesDataset, PollingVotesDataset } from "./pollingPlaces";
import type { CampaignRegistration, RegistrationApiSummary } from "./registrations";
import type { PartySpectrumRegistry, SpectrumSourceContest } from "./spectrum";
import type { PartySpectrumIndex } from "../utils/spectrum/index.ts";

export type OrdemFerramenta = "maiores" | "menores";

export type FonteFerramenta = {
  descricao: string;
  ano?: number;
  pleito?: string;
  ondaSurvey?: number;
  url?: string;
};

export type RespostaFerramentaOk<T> = {
  ok: true;
  tipo: string;
  dados: T[];
  total: number;
  fonte: FonteFerramenta;
  avisos: string[];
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

export type ContextoAgente = {
  municipios: MunicipalityProfile[];
  eleitoradoEstadual: number;
  anoEleitorado: number;
  fonteEleitorado: string;
  eleicoes: ElectionDataset;
  registroPartidos: PartySpectrumRegistry;
  indicePartidos: PartySpectrumIndex;
  pleitos: SpectrumSourceContest[];
  trajetoriaCandidata: CandidateDataset | null;
  indiceEleitorado: ElectorateIndex;
  cadastros: CampaignRegistration[];
  cadastrosResumo: RegistrationApiSummary | null;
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
};

export type ChamadaFerramentaModelo = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type MensagemAgente = {
  role: "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: ChamadaFerramentaModelo[] | null;
  tool_call_id?: string | null;
};

export type MensagemChat = {
  autor: "usuario" | "agente";
  texto: string;
  ferramentas: string[];
};

export type StatusAgente = {
  carregando: boolean;
  disponivel?: boolean;
  modelo?: string | null;
  motivo?: string;
};

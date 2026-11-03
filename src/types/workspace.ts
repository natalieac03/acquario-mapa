/**
 * Tipos da área de trabalho: origem da seleção, camadas, histórico e abas.
 * - "candidato" em MapLayerId é a camada da aba da candidata (desempenho nominal
 *   dela no pleito e métrica do painel); fica na união para a troca de camada
 *   passar por um lugar só, inclusive o rebaixamento para a camada padrão quando
 *   o dado pedido ainda não foi gerado.
 * - "ads" e "social" são abas reservadas a módulos ainda sem dado (mídia paga e
 *   redes sociais): ficam no tipo para barra de abas, uiBus e roteamento.
 */
export type SelectionSource =
  | "map"
  | "municipality"
  | "cep"
  | "place"
  | "analysis"
  | "election"
  | "registration"
  | "spectrum"
  | "polling"
  | "selection"
  | "workspace";

export type MapLayerId =
  | "analysis"
  | "emendas"
  | "desastres"
  | "election"
  | "registration"
  | "spectrum"
  | "polling"
  | "candidato";

export type MunicipalitySelectionEvent = {
  id: string;
  source: SelectionSource;
  visitedAt: number;
  sequence: number;
};

export type MunicipalityHistoryEntry = {
  id: string;
  source: SelectionSource;
  visitedAt: number;
};

export type SidebarTab =
  | "overview"
  | "analysis"
  | "elections"
  | "candidate"
  | "registrations"
  | "ads"
  | "social"
  | "spectrum"
  | "polling"
  | "emendas"
  | "desastres"
  | "selection"
  | "compare"
  | "history";

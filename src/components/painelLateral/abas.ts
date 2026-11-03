/**
 * Abas do painel lateral e suas regras.
 *
 * - Fileira principal: Anúncios e Redes ficam junto de Cadastros (operação);
 *   na demonstração pública essas três somem. "history" não tem botão: abre
 *   pelo menu "três linhas" do cabeçalho, via uiBus.
 * - Abas que trazem a própria camada: indo para uma delas manda a camada de
 *   destino, então sair da aba não reseta o mapa. A candidata fica fora: a
 *   camada dela tem regra própria de saída.
 * - Seleção abre a aba da fonte; as demais fontes abrem o Resumo.
 * - Só fontes de ação direta no mapa ou na busca contam para a adição
 *   automática à comparação ("registration" e "polling" são as do clique no
 *   mapa com essas camadas); listas dos painéis trocam de aba de propósito.
 */
import {
  BadgeDollarSign,
  BarChart3,
  CloudLightning,
  GitCompareArrows,
  LayoutDashboard,
  ScanLine,
  Scale,
  School,
  Share2,
  TrendingUp,
  UsersRound,
  Vote,
  Landmark,
} from "lucide-react";
import { CANDIDATA } from "../../config/campanha.ts";
import { PUBLIC_DEMO, abaPermitida } from "../../config/publicDemo";
import type { MapLayerId, SelectionSource, SidebarTab } from "../../types/workspace";

type SidebarTabDefinition = {
  id: SidebarTab;
  label: string;
  icon: typeof LayoutDashboard;
};

const todasAsAbas: SidebarTabDefinition[] = [
  { id: "overview", label: "Resumo", icon: LayoutDashboard },
  { id: "analysis", label: "Análise", icon: BarChart3 },
  { id: "elections", label: "Eleições", icon: Vote },
  { id: "candidate", label: CANDIDATA.rotuloAba, icon: TrendingUp },
  { id: "registrations", label: "Cadastros", icon: UsersRound },
  { id: "ads", label: "Anúncios", icon: BadgeDollarSign },
  { id: "social", label: "Redes", icon: Share2 },
  { id: "spectrum", label: "Espectro", icon: Scale },
  { id: "emendas", label: "Emendas", icon: Landmark },
  { id: "desastres", label: "Desastres", icon: CloudLightning },
  { id: "polling", label: "Locais", icon: School },
  { id: "selection", label: "Seleção", icon: ScanLine },
  { id: "compare", label: "Comparar", icon: GitCompareArrows },
];
export const tabs = todasAsAbas.filter((tab) => abaPermitida(tab.id, PUBLIC_DEMO));


export const CAMADA_DA_ABA: Partial<Record<SidebarTab, MapLayerId>> = {
  analysis: "analysis",
  elections: "election",
  registrations: "registration",
  spectrum: "spectrum",
  emendas: "emendas",
  desastres: "desastres",
  polling: "polling",
};

export const ABA_DO_PEDIDO = {
  analysis: "analysis",
  election: "elections",
  registration: "registrations",
  spectrum: "spectrum",
  polling: "polling",
  candidate: "candidate",
  desastres: "desastres",
  emendas: "emendas",
  selection: "selection",
} as const satisfies Record<string, SidebarTab>;

export const ABA_DA_FONTE: Partial<Record<SelectionSource, SidebarTab>> = {
  election: "elections",
  registration: "registrations",
  spectrum: "spectrum",
  polling: "polling",
};

export const MAP_OR_SEARCH_SOURCES: ReadonlySet<SelectionSource> = new Set([
  "map",
  "municipality",
  "cep",
  "place",
  "registration",
  "polling",
]);

/**
 * Navegação do painel lateral: aba ativa e visível (o conteúdo segue com atraso
 * para a aba anterior ficar na tela enquanto o chunk da nova desce), painel no
 * celular, troca de aba com a camada certa e seleção a partir das listas.
 * - Seleção nova registra a visita e abre a aba da fonte; com a comparação
 *   aberta, clique e busca não trocam de aba: o município entra na comparação
 *   (sem duplicar; cheia, aviso em nonce que reinicia e some sozinho).
 * - Com a aba fechada só o ponteiro da última seleção avança: nada entra na
 *   comparação retroativamente (nem no mount, nem na troca de abas).
 * - Vitrine pública: aba oculta nunca abre, nem por atalho (cai no Resumo).
 *   Histórico pendente não pede a camada de eleições; trajetória pendente é
 *   rebaixada pelo MunicipalityLayer. Sair da aba da candidata por escolha
 *   devolve a camada padrão (clique no mapa não passa por aí).
 * - openTabRef evita reassinar o uiBus a cada render (openTab é recriada sempre).
 */
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { PUBLIC_DEMO, abaPermitida } from "../../config/publicDemo";
import type { MapLayerId, MunicipalitySelectionEvent, SidebarTab } from "../../types/workspace";
import { assinarAbrirAba } from "../../utils/uiBus";
import { MAX_COMPARISON_ITEMS } from "../../utils/workspace";
import { useSelecao, useUi } from "../mapa/contextos";
import { precarregarAbas } from "../panel/abas";
import { ABA_DA_FONTE, ABA_DO_PEDIDO, CAMADA_DA_ABA, MAP_OR_SEARCH_SOURCES } from "./abas.ts";

type FonteDoPainel = NonNullable<Parameters<ReturnType<typeof useSelecao>["handlePanelSelection"]>[1]>;

function useAbaDaSelecao(
  activeTab: SidebarTab,
  abrir: (aba: SidebarTab) => void,
  setMobileOpen: (aberto: boolean) => void,
) {
  const { selectionEvent, workspace } = useSelecao();
  const recordVisit = workspace.recordVisit;
  const handledSelectionSequenceRef = useRef(0);
  useEffect(() => {
    if (!selectionEvent || selectionEvent.sequence === handledSelectionSequenceRef.current) return;
    handledSelectionSequenceRef.current = selectionEvent.sequence;
    recordVisit(selectionEvent);
    if (activeTab === "compare" && MAP_OR_SEARCH_SOURCES.has(selectionEvent.source)) {
      setMobileOpen(true);
      return;
    }
    abrir(ABA_DA_FONTE[selectionEvent.source] ?? "overview");
  }, [abrir, activeTab, recordVisit, selectionEvent, setMobileOpen]);
}

function acaoDaComparacao(evento: MunicipalitySelectionEvent, comparisonIds: string[]) {
  if (!MAP_OR_SEARCH_SOURCES.has(evento.source)) return "nada";
  if (comparisonIds.includes(evento.id)) return "nada";
  return comparisonIds.length >= MAX_COMPARISON_ITEMS ? "avisar" : "adicionar";
}

function useComparacaoAutomatica(activeTab: SidebarTab) {
  const { selectionEvent, workspace } = useSelecao();
  const [compareLimitNotice, setCompareLimitNotice] = useState(0);
  const compareHandledSequenceRef = useRef(0);
  const addToComparison = workspace.addToComparison;
  const comparisonIds = workspace.comparison;

  useEffect(() => {
    const sequence = selectionEvent?.sequence ?? 0;
    if (activeTab !== "compare") {
      compareHandledSequenceRef.current = sequence;
      return;
    }
    if (!selectionEvent || sequence === compareHandledSequenceRef.current) return;
    compareHandledSequenceRef.current = sequence;
    const acao = acaoDaComparacao(selectionEvent, comparisonIds);
    if (acao === "avisar") setCompareLimitNotice((nonce) => nonce + 1);
    if (acao === "adicionar") addToComparison(selectionEvent.id);
  }, [activeTab, addToComparison, comparisonIds, selectionEvent]);

  useEffect(() => {
    if (compareLimitNotice === 0) return;
    const timer = window.setTimeout(() => setCompareLimitNotice(0), 6000);
    return () => window.clearTimeout(timer);
  }, [compareLimitNotice]);

  return compareLimitNotice;
}

function usePedidosDoMapa(abrir: (aba: SidebarTab) => void) {
  const { pedidos } = useUi();
  const pedidosVistosRef = useRef<Record<string, number>>({});
  useEffect(() => {
    for (const [aba, contador] of Object.entries(pedidos)) {
      if (contador <= 0 || pedidosVistosRef.current[aba] === contador) continue;
      pedidosVistosRef.current[aba] = contador;
      abrir(ABA_DO_PEDIDO[aba as keyof typeof ABA_DO_PEDIDO]);
    }
  }, [abrir, pedidos]);
}

export function useNavegacaoDoPainel({
  trocarCamada,
  eleicaoPendente,
}: {
  trocarCamada: (camada: MapLayerId) => void;
  eleicaoPendente: boolean;
}) {
  const { handlePanelSelection, resetMap } = useSelecao();
  const [abaPedida, setActiveTab] = useState<SidebarTab>("overview");
  const activeTab: SidebarTab = abaPermitida(abaPedida, PUBLIC_DEMO)
    ? abaPedida
    : "overview";
  const abaVisivel = useDeferredValue(activeTab);
  const [mobileOpen, setMobileOpen] = useState(false);
  const abrirRef = useRef((aba: SidebarTab) => {
    setActiveTab(aba);
    setMobileOpen(true);
  });
  const abrir = abrirRef.current;

  useAbaDaSelecao(activeTab, abrir, setMobileOpen);
  const compareLimitNotice = useComparacaoAutomatica(activeTab);
  usePedidosDoMapa(abrir);
  useEffect(() => precarregarAbas(), []);

  const openTab = (tab: SidebarTab) => {
    if (!abaPermitida(tab, PUBLIC_DEMO)) return;
    const camada = tab === "elections" && eleicaoPendente ? undefined : CAMADA_DA_ABA[tab];
    if (camada) trocarCamada(camada);
    if (tab === "candidate") {
      trocarCamada("candidato");
    } else if (activeTab === "candidate" && !camada) {
      trocarCamada("analysis");
    }
    abrir(tab);
  };

  const openTabRef = useRef<(tab: SidebarTab) => void>(() => {});
  useEffect(() => assinarAbrirAba((aba) => openTabRef.current(aba)), []);
  openTabRef.current = openTab;

  const selecionarEm = (aba: SidebarTab, fonte: FonteDoPainel) => (id: string) => {
    abrir(aba);
    handlePanelSelection(id, fonte);
  };

  const fechar = () => {
    if (window.matchMedia("(max-width: 760px)").matches) {
      setMobileOpen(false);
      return;
    }
    setActiveTab("overview");
    resetMap();
  };

  const reiniciar = () => {
    setActiveTab("overview");
    setMobileOpen(false);
    resetMap();
  };

  return { activeTab, abaVisivel, mobileOpen, compareLimitNotice, openTab, selecionarEm, fechar, reiniciar };
}

export type NavegacaoDoPainel = ReturnType<typeof useNavegacaoDoPainel>;

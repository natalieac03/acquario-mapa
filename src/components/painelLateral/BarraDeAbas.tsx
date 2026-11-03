/**
 * Barra de abas do painel lateral. O badge de contagem é compartilhado com o
 * menu hambúrguer; aba de dado ainda não gerado segue clicável e o título diz o
 * que falta rodar.
 */
import { X } from "lucide-react";
import type { SidebarTab } from "../../types/workspace";
import { useCadastros, useEleicao, useSelecao } from "../mapa/contextos";
import { tabs } from "./abas.ts";
import { classe } from "./estilo.ts";
import type { NavegacaoDoPainel } from "./useNavegacaoDoPainel.ts";

function useContagemDaAba() {
  const { workspace, territorialSelection } = useSelecao();
  const { registrationModel } = useCadastros();
  const contagens: Partial<Record<SidebarTab, number>> = {
    compare: workspace.comparison.length,
    selection: territorialSelection.ids.length,
    history: workspace.history.length,
    registrations: registrationModel.coveredMunicipalityCount,
  };
  return (aba: SidebarTab) => contagens[aba] ?? 0;
}

function useTituloDaAba() {
  const { electionModel, candidateModel } = useEleicao();
  return (aba: SidebarTab) => {
    if (aba === "elections" && electionModel === null) {
      return "Histórico do TSE ainda não gerado — rode bash gerar_dados.sh";
    }
    if (aba === "candidate" && candidateModel === null) {
      return "Trajetória da candidata ainda não gerada — rode bash gerar_dados.sh";
    }
    return undefined;
  };
}

export function BarraDeAbas({ navegacao }: { navegacao: NavegacaoDoPainel }) {
  const { selected } = useSelecao();
  const contagem = useContagemDaAba();
  const titulo = useTituloDaAba();
  const { activeTab, mobileOpen, openTab, fechar } = navegacao;
  return (
    <div className={classe("sidebar-toolbar")}>
      <div className={classe("sidebar-tabs")} role="tablist" aria-label="Painel lateral">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const count = contagem(tab.id);
          return (
            <button
              id={`sidebar-${tab.id}-tab`}
              className={classe(activeTab === tab.id ? "sidebar-tab--active" : "")}
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`sidebar-${tab.id}-panel`}
              title={titulo(tab.id)}
              onClick={() => openTab(tab.id)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              {count > 0 && <small>{count}</small>}
            </button>
          );
        })}
      </div>

      {(selected || activeTab !== "overview" || mobileOpen) && (
        <button className={classe("panel-close")} type="button" onClick={fechar} aria-label="Fechar painel lateral">
          <X size={18} />
        </button>
      )}
    </div>
  );
}

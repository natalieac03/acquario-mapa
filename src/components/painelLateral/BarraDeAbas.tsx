/**
 * Navegação do painel lateral numa fileira: Resumo (fora dos grupos: é o cartão do
 * município), os grupos Dados e Campanha (tablist com setas, Home e End) e o município
 * em leitura; abaixo, a grade de abas do grupo escolhido. Trocar de grupo troca a grade,
 * não o conteúdo; um ponto no outro grupo diz onde está a aba aberta. Expandir e fechar
 * ficam empilhados à direita. O badge de contagem é o mesmo do menu; aba de dado ainda
 * não gerado segue clicável e o título diz o que falta rodar.
 */
import { Briefcase, LayoutDashboard, Map as MapIcon, Maximize2, Minimize2, X } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { useGrupoDoPainel } from "../../hooks/useGrupoDoPainel";
import type { SidebarTab } from "../../types/workspace";
import { ABAS_POR_GRUPO, grupoDaAba, type GrupoDoPainel } from "../../utils/painelGrupos";
import { useCadastros, useEleicao, useSelecao } from "../mapa/contextos";
import { tabs } from "./abas.ts";
import { classe } from "./estilo.ts";
import { PonteParaASelecao } from "./PonteParaASelecao.tsx";
import type { NavegacaoDoPainel } from "./useNavegacaoDoPainel.ts";

const GRUPOS_DO_PAINEL: { id: GrupoDoPainel; rotulo: string; descricao: string; icone: typeof MapIcon }[] = [
  { id: "dados", rotulo: "Dados", descricao: "território e população", icone: MapIcon },
  { id: "campanha", rotulo: "Campanha", descricao: "ferramentas da equipe", icone: Briefcase },
];

const TECLAS: Record<string, (indice: number, total: number) => number> = {
  ArrowRight: (i) => i + 1,
  ArrowDown: (i) => i + 1,
  ArrowLeft: (i) => i - 1,
  ArrowUp: (i) => i - 1,
  Home: () => 0,
  End: (_i, total) => total - 1,
};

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

type Grupos = { grupo: GrupoDoPainel; trocarGrupo: (grupo: GrupoDoPainel) => void };

function SegmentosDoPainel({ navegacao, grupo, trocarGrupo }: { navegacao: NavegacaoDoPainel } & Grupos) {
  const { selected } = useSelecao();
  const { activeTab, openTab } = navegacao;
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);
  const aoTeclar = (evento: KeyboardEvent<HTMLButtonElement>, indice: number) => {
    const destino = TECLAS[evento.key];
    if (!destino) return;
    evento.preventDefault();
    const total = GRUPOS_DO_PAINEL.length;
    const proximo = ((destino(indice, total) % total) + total) % total;
    trocarGrupo(GRUPOS_DO_PAINEL[proximo].id);
    botoes.current[proximo]?.focus();
  };
  return (
    <div className={classe("sidebar-segmentos")}>
      <button
        type="button"
        className={classe(`sidebar-resumo${activeTab === "overview" ? " is-active" : ""}`)}
        aria-current={activeTab === "overview" ? true : undefined}
        onClick={() => openTab("overview")}
      >
        <LayoutDashboard size={14} aria-hidden />
        <span>Resumo</span>
      </button>
      <div className={classe("sidebar-grupos")} role="tablist" aria-label="Áreas do painel">
        {GRUPOS_DO_PAINEL.map((definicao, indice) => {
          const Icone = definicao.icone;
          const ativo = grupo === definicao.id;
          const comAbaAberta = !ativo && grupoDaAba(activeTab) === definicao.id;
          return (
            <button
              key={definicao.id}
              ref={(elemento) => {
                botoes.current[indice] = elemento;
              }}
              id={`grupo-${definicao.id}-aba`}
              type="button"
              role="tab"
              aria-selected={ativo}
              aria-controls="sidebar-grupo-painel"
              tabIndex={ativo ? 0 : -1}
              title={`${definicao.rotulo}: ${definicao.descricao}`}
              className={classe(
                ["sidebar-grupo", ativo ? "is-active" : "", comAbaAberta ? "is-com-aba-aberta" : ""].join(" "),
              )}
              onClick={() => trocarGrupo(definicao.id)}
              onKeyDown={(evento) => aoTeclar(evento, indice)}
            >
              <Icone size={14} aria-hidden />
              <span className={classe("sidebar-grupo__rotulo")}>{definicao.rotulo}</span>
              <span className="sr-only">{`: ${definicao.descricao}`}</span>
            </button>
          );
        })}
      </div>
      <small className={classe("sidebar-segmentos__contexto")}>
        {selected ? selected.name : "nenhum município selecionado"}
      </small>
    </div>
  );
}

function GradeDoGrupo({ navegacao, grupo }: { navegacao: NavegacaoDoPainel; grupo: GrupoDoPainel }) {
  const contagem = useContagemDaAba();
  const titulo = useTituloDaAba();
  const { activeTab, openTab } = navegacao;
  const abas = ABAS_POR_GRUPO[grupo].flatMap((id) => tabs.filter((tab) => tab.id === id));
  return (
    <div
      key={grupo}
      id="sidebar-grupo-painel"
      role="tabpanel"
      aria-labelledby={`grupo-${grupo}-aba`}
      className={classe("sidebar-grupo-painel")}
    >
      <div className={classe("sidebar-tabs")} role="tablist" aria-label={`Abas de ${grupo}`}>
        {abas.map((tab) => {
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
      {grupo === "dados" && <PonteParaASelecao abrirSelecao={() => openTab("selection")} />}
    </div>
  );
}

type Expansao = { expandido: boolean; alternarExpandido: () => void };

export function BarraDeAbas({ navegacao, expandido, alternarExpandido }: { navegacao: NavegacaoDoPainel } & Expansao) {
  const { selected } = useSelecao();
  const { grupo, trocarGrupo } = useGrupoDoPainel();
  const { activeTab, mobileOpen, fechar } = navegacao;
  const rotuloExpandir = expandido ? "Voltar ao painel lateral" : "Abrir em página inteira";
  return (
    <div className={classe("sidebar-toolbar")}>
      <div className={classe("sidebar-navegacao")}>
        <SegmentosDoPainel navegacao={navegacao} grupo={grupo} trocarGrupo={trocarGrupo} />
        <GradeDoGrupo navegacao={navegacao} grupo={grupo} />
      </div>
      <div className={classe("sidebar-acoes")}>
        <button
          className={classe("panel-expand")}
          type="button"
          onClick={alternarExpandido}
          aria-pressed={expandido}
          title={rotuloExpandir}
          aria-label={rotuloExpandir}
        >
          {expandido ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
        {(selected || activeTab !== "overview" || mobileOpen) && (
          <button
            className={classe("panel-close")}
            type="button"
            onClick={() => {
              fechar();
              if (expandido) alternarExpandido();
            }}
            aria-label="Fechar painel lateral"
          >
            <X size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

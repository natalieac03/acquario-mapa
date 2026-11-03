/**
 * Gaveta de áreas do cabeçalho (☰): as áreas que não cabem na fileira de abas do
 * painel. Diálogo modal que entra pela esquerda; cada item fecha a gaveta e abre a área.
 */
import { BarChart3, CloudLightning, Compass, History, Landmark, Menu, X, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { CANDIDATA } from "../../config/campanha.ts";
import { pedirAbrirAba } from "../../utils/uiBus";
import { useGaveta } from "./useGaveta.ts";

type Area = { id: string; Icone: LucideIcon; titulo: string; descricao: string; acao: () => void };

export type AcoesDaGaveta = {
  onAbrirEstatisticas: () => void;
  onAbrirOportunidades: () => void;
  onAbrirEmendas: () => void;
};

function areasDaGaveta({ onAbrirEstatisticas, onAbrirOportunidades, onAbrirEmendas }: AcoesDaGaveta): Area[] {
  return [
    {
      id: "history",
      Icone: History,
      titulo: "Histórico e salvos",
      descricao: "municípios visitados e favoritos",
      acao: () => pedirAbrirAba("history"),
    },
    {
      id: "estatisticas",
      Icone: BarChart3,
      titulo: "Estatísticas",
      descricao: `campanhas de ${CANDIDATA.nomeCompleto}`,
      acao: onAbrirEstatisticas,
    },
    {
      id: "oportunidades",
      Icone: Compass,
      titulo: "Oportunidades",
      descricao: "onde investir, por tipo de território",
      acao: onAbrirOportunidades,
    },
    {
      id: "emendas",
      Icone: Landmark,
      titulo: "Emendas",
      descricao: "recursos federais por município e partido",
      acao: onAbrirEmendas,
    },
    {
      id: "desastres",
      Icone: CloudLightning,
      titulo: "Desastres",
      descricao: "eventos, impactos e recorrência municipal",
      acao: () => pedirAbrirAba("desastres"),
    },
  ];
}

export function GavetaDeAreas(acoes: AcoesDaGaveta) {
  const { aberto, montado, gatilho, painel, fechar, alternar } = useGaveta();
  const tituloId = useId();
  const saindo = aberto ? "" : " is-saindo";

  return (
    <>
      <button
        ref={gatilho}
        type="button"
        className="header-menu__trigger"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-controls="gaveta-de-areas"
        title="Mais áreas"
        onClick={alternar}
      >
        <Menu size={18} aria-hidden />
        <span className="sr-only">Abrir menu de áreas</span>
      </button>

      {montado && (
        <>
          <div className={`gaveta__veu${saindo}`} onClick={fechar} aria-hidden />
          <div
            ref={painel}
            id="gaveta-de-areas"
            className={`gaveta${saindo}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={tituloId}
          >
            <header className="gaveta__cabecalho">
              <h2 id={tituloId}>Áreas</h2>
              <button type="button" className="gaveta__fechar" onClick={fechar}>
                <X size={18} aria-hidden />
                <span className="sr-only">Fechar menu de áreas</span>
              </button>
            </header>
            <nav className="gaveta__nav">
              {areasDaGaveta(acoes).map(({ id, Icone, titulo, descricao, acao }) => (
                <button
                  key={id}
                  type="button"
                  className="gaveta__item"
                  onClick={() => {
                    fechar();
                    acao();
                  }}
                >
                  <Icone size={18} aria-hidden />
                  <span className="gaveta__item-titulo">{titulo}</span>
                  <small className="gaveta__item-descricao">{descricao}</small>
                </button>
              ))}
            </nav>
          </div>
        </>
      )}
    </>
  );
}

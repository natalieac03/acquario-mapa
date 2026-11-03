/**
 * Janela "Oportunidades" ("onde investir"): overlay de tela inteira aberto pelo
 * menu do cabeçalho, separado das abas do painel lateral (que respondem "como
 * está o mapa agora"), no mesmo padrão de stats/StatsWindow.tsx.
 *
 * - Dois painéis: rail com os tipos sempre visíveis (contagem e barra
 *   proporcional), filtros no pé do rail porque agem sobre todos os tipos, e
 *   gate e metodologia como itens de navegação; conteúdo à direita.
 * - Esc fecha e o foco nasce no botão de fechar, como no StatsWindow.
 * - A janela cobre o mapa e não seleciona nele; o estado local só diz qual
 *   território mostra a lista de "perfil parecido" expandida.
 * - Toda a aritmética fica nos motores puros de utils (opportunity,
 *   territoryFeatures, opportunityTypes, clustering, expectedPerformance,
 *   opportunityGate); aqui é só composição visual.
 */
import { Compass, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CANDIDATA } from "../../config/campanha.ts";
import { ESTADO } from "../../config/estado.ts";
import { analisarOportunidades } from "./analise.ts";
import { CorpoDasOportunidades } from "./CorpoDasOportunidades.tsx";
import { DADOS_PENDENTES, TIPOS_ORDENADOS, classe, type Vista } from "./comum.ts";



type Props = {
  onClose: () => void;
};

export function OpportunitiesWindow({ onClose }: Props) {
  const fecharRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    fecharRef.current?.focus();
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onClose();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onClose]);

  const [vista, setVista] = useState<Vista>({ tipo: TIPOS_ORDENADOS[0] });
  const [similaridadeMinima, setSimilaridadeMinima] = useState(0);
  const [somenteComAviso, setSomenteComAviso] = useState(false);
  const [territorioExpandido, setTerritorioExpandido] = useState<string | null>(null);

  const analise = useMemo(() => analisarOportunidades(), []);

  return (
    <div
      className={classe("stats-window")}
      role="dialog"
      aria-modal="true"
      aria-labelledby="opportunities-window-title"
    >
      <header className={classe("stats-window__header")}>
        <div className={classe("stats-window__title")}>
          <Compass size={18} aria-hidden />
          <div>
            <h2 id="opportunities-window-title">Oportunidades</h2>
            <span>
              Descoberta territorial · {CANDIDATA.nomeCompleto} · {ESTADO.nome}
            </span>
          </div>
        </div>
        <button
          type="button"
          className={classe("stats-window__close")}
          onClick={onClose}
          ref={fecharRef}
        >
          <X size={16} aria-hidden />
          <span>Fechar</span>
        </button>
      </header>

      {DADOS_PENDENTES || analise === null ? (
        <div className={classe("stats-window__body stats-window__body--empty")}>
          <div className={classe("workspace-empty-state stats-empty-state")}>
            <Compass size={26} aria-hidden />
            <strong>Dados ainda não gerados</strong>
            <span>
              Esta janela cruza a votação apurada do candidato com os
              indicadores do IBGE. Rode <code>bash gerar_dados.sh</code> na
              raiz do projeto e volte aqui.
            </span>
          </div>
        </div>
      ) : (
        <CorpoDasOportunidades
          analise={analise}
          janela={{
            vista,
            setVista,
            similaridadeMinima,
            setSimilaridadeMinima,
            somenteComAviso,
            setSomenteComAviso,
            territorioExpandido,
            setTerritorioExpandido,
          }}
        />
      )}
    </div>
  );
}

export default OpportunitiesWindow;

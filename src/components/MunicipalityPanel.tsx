/** Painel lateral: lê o estado dos contextos do mapa e carrega cada aba sob demanda. */
import { PanelRightOpen } from "lucide-react";
import { classesDoModulo } from "../utils/classes";
import { useAnalise, useEleicao, useSelecao } from "./mapa/contextos";
import { BarraDeAbas } from "./painelLateral/BarraDeAbas.tsx";
import { ConteudoDoPainel } from "./painelLateral/ConteudoDoPainel.tsx";
import { useNavegacaoDoPainel } from "./painelLateral/useNavegacaoDoPainel.ts";
import estilos from "./MunicipalityPanel.module.css";

const classe = classesDoModulo(estilos);

export function MunicipalityPanel() {
  const { trocarCamada } = useAnalise();
  const { electionModel } = useEleicao();
  const { selected, workspace } = useSelecao();
  const navegacao = useNavegacaoDoPainel({ trocarCamada, eleicaoPendente: electionModel === null });
  const { mobileOpen, openTab } = navegacao;

  return (
    <>
      <aside
        className={classe(
          [
            "municipality-panel",
            selected ? "municipality-panel--open" : "",
            mobileOpen ? "municipality-panel--mobile-open" : "",
          ]
            .filter(Boolean)
            .join(" "),
        )}
        aria-label="Painel territorial"
      >
        <BarraDeAbas navegacao={navegacao} />
        <ConteudoDoPainel navegacao={navegacao} />
      </aside>

      {!mobileOpen && (
        <button className={classe("mobile-workspace-trigger")} type="button" onClick={() => openTab("history")}>
          <PanelRightOpen size={17} />
          Territórios
          {workspace.history.length > 0 && <span>{workspace.history.length}</span>}
        </button>
      )}
    </>
  );
}

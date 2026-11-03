/**
 * Painel lateral: lê o estado dos contextos do mapa e carrega cada aba sob demanda. Pode
 * abrir em página inteira; Escape volta ao painel e fechar o painel sai da expansão junto.
 */
import { PanelRightOpen } from "lucide-react";
import { useEffect, useState } from "react";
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
  const [expandido, setExpandido] = useState(false);
  useEffect(() => {
    if (!expandido) return;
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setExpandido(false);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [expandido]);
  const emPaginaInteira = expandido;

  return (
    <>
      <aside
        className={classe(
          [
            "municipality-panel",
            selected ? "municipality-panel--open" : "",
            mobileOpen ? "municipality-panel--mobile-open" : "",
            emPaginaInteira ? "municipality-panel--expandido" : "",
          ]
            .filter(Boolean)
            .join(" "),
        )}
        aria-label="Painel territorial"
        {...(emPaginaInteira ? { role: "dialog" as const } : {})}
      >
        <BarraDeAbas
          navegacao={navegacao}
          expandido={emPaginaInteira}
          alternarExpandido={() => setExpandido((atual) => !atual)}
        />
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

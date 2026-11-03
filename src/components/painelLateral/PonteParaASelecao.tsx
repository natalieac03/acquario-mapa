/**
 * Ponte do grupo Dados para a Campanha: o município em leitura entra na seleção
 * estratégica pelo mesmo toggle da aba Seleção, então as duas não divergem. Só aparece
 * com município escolhido.
 */
import { Check, ListPlus } from "lucide-react";
import { MAX_TERRITORIAL_SELECTION } from "../../utils/selection";
import { useSelecao } from "../mapa/contextos";
import { classe } from "./estilo.ts";

export function PonteParaASelecao({ abrirSelecao }: { abrirSelecao: () => void }) {
  const { selected, territorialSelection } = useSelecao();
  if (!selected) return null;
  const naSelecao = territorialSelection.ids.includes(selected.id);
  const cheia = territorialSelection.ids.length >= MAX_TERRITORIAL_SELECTION;
  return (
    <div className={classe("sidebar-ponte")} role="status" aria-live="polite">
      {naSelecao ? (
        <>
          <span className={classe("sidebar-ponte__feito")}>
            <Check size={14} aria-hidden />
            Na seleção da campanha
          </span>
          <button type="button" className={classe("sidebar-ponte__ir")} onClick={abrirSelecao}>
            Ver seleção
          </button>
        </>
      ) : (
        <button
          type="button"
          className={classe("sidebar-ponte__adicionar")}
          disabled={cheia}
          title={cheia ? `A seleção já está com ${MAX_TERRITORIAL_SELECTION} municípios` : undefined}
          onClick={() => territorialSelection.toggleId(selected.id)}
        >
          <ListPlus size={14} aria-hidden />
          Adicionar à seleção
        </button>
      )}
    </div>
  );
}

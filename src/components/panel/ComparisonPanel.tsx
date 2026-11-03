/**
 * Aba Comparar: municípios lado a lado, até MAX_COMPARISON_ITEMS.
 *
 * O aviso de limite (limitNoticeVisible) aparece ao tentar adicionar com a lista
 * cheia; usa role="status" para ser anunciado a leitores de tela sem roubar o foco.
 */
import { Trash2 } from "lucide-react";
import type { MunicipalityProfile } from "../../types/electorate";
import { MAX_COMPARISON_ITEMS } from "../../utils/workspace";
import { ConteudoDaComparacao } from "./comparacao/ConteudoDaComparacao.tsx";

type ComparisonPanelProps = {
  municipalities: MunicipalityProfile[];
  limitNoticeVisible?: boolean;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onBackToOverview: () => void;
};



function useVisao({
  municipalities,
  limitNoticeVisible = false,
  onSelect,
  onRemove,
  onClear,
  onBackToOverview,
}: ComparisonPanelProps) {

  return { municipalities, limitNoticeVisible, onSelect, onRemove, onClear, onBackToOverview };
}

export type VisaoDaComparacao = ReturnType<typeof useVisao>;

export function ComparisonPanel(props: ComparisonPanelProps) {
  const visao = useVisao(props);
  const { municipalities, limitNoticeVisible, onClear } = visao;

  return (
    <div className="sidebar-view" role="tabpanel" id="sidebar-compare-panel">
      <div className="workspace-view-header">
        <div>
          <span className="panel-eyebrow">Análise lado a lado</span>
          <h2>Comparar municípios</h2>
        </div>
        {municipalities.length > 0 && (
          <button
            className="workspace-clear-button"
            type="button"
            onClick={onClear}
            aria-label="Limpar comparação"
            title="Limpar comparação"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>

      <p className="workspace-description">
        Compare até três municípios com indicadores oficiais do TSE e do IBGE,
        mantendo o ano de cada fonte visível.
      </p>

      {limitNoticeVisible && (
        <p className="comparison-limit-notice" role="status">
          Limite de {MAX_COMPARISON_ITEMS} municípios — remova um para
          adicionar outro.
        </p>
      )}

      <ConteudoDaComparacao visao={visao} />

      <p className="comparison-note">
        As barras são relativas somente aos municípios adicionados. Anos
        distintos refletem a publicação oficial de cada indicador; não são
        tratados como se pertencessem ao mesmo período.
      </p>
    </div>
  );
}

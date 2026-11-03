/**
 * Título da aba Cadastros com o botão de restaurar filtros.
 */
import { RotateCcw } from "lucide-react";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function CabecalhoDosCadastros({ visao }: { visao: VisaoDosCadastros }) {
  const { onReset } = visao;
  return (
    <>
        <div className="workspace-view-header">
          <div>
            <span className="panel-eyebrow">Operação de campanha</span>
            <h2>Cadastros</h2>
          </div>
          <button
            className="workspace-clear-button analysis-reset-button"
            type="button"
            onClick={onReset}
            title="Restaurar filtros"
            aria-label="Restaurar filtros"
          >
            <RotateCcw size={16} />
          </button>
        </div>

        <p className="workspace-description">
          Acompanhe cadastros consentidos por município, bairro e prefixo de CEP.
          O mapa mostra somente grupos, nunca pessoas.
        </p>
    </>
  );
}

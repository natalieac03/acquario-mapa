/**
 * Retorno das operações da aba Cadastros e a limpeza dos testes locais do modo demo.
 */
import { AlertTriangle, CheckCircle2, LoaderCircle, Trash2 } from "lucide-react";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function AvisosDosCadastros({ visao }: { visao: VisaoDosCadastros }) {
  const { mode, loading, error, localRecordCount, onClearLocal, feedback, feedbackError, showFeedback } = visao;
  return (
    <>
        {mode === "synthetic-demo" && localRecordCount > 0 && (
          <button className="registration-clear-local" type="button" onClick={() => { if (window.confirm("Remover somente os cadastros de teste adicionados neste navegador?")) { onClearLocal(); showFeedback("Cadastros locais de teste removidos."); } }}><Trash2 size={14} /> Limpar {localRecordCount} testes locais</button>
        )}

        {(feedback || error || loading) && (
          <div className={`registration-feedback ${feedbackError || error ? "registration-feedback--error" : ""}`} role="status" aria-live="polite">
            {loading ? <LoaderCircle className="spin" size={15} /> : feedbackError || error ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
            <span>{loading ? "Carregando cadastros…" : feedback || error}</span>
          </div>
        )}
    </>
  );
}

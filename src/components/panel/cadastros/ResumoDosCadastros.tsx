/**
 * Totais da aba Cadastros e o cartão do município selecionado.
 */
import { MapPin } from "lucide-react";
import { formatInteger } from "../../../utils/electorate";
import type { VisaoDosCadastros } from "../CampaignRegistrationsPanel.tsx";

export function ResumoDosCadastros({ visao }: { visao: VisaoDosCadastros }) {
  const { model, selectedItem } = visao;
  return (
    <>
        <section className="analysis-summary registration-summary" aria-label="Resumo dos cadastros">
          <div><span>Cadastros válidos</span><strong>{formatInteger(model.validRecordCount)}</strong></div>
          <div><span>Municípios cobertos</span><strong>{model.coveredMunicipalityCount}</strong><small>de 246</small></div>
          <div><span>Últimos 30 dias</span><strong>{formatInteger(model.recentRecordCount)}</strong></div>
          <div><span>Pendentes</span><strong>{formatInteger(model.pendingRecordCount)}</strong></div>
        </section>

        {selectedItem && (
          <section className="registration-selected-card">
            <div><MapPin size={14} /><span>Município selecionado</span></div>
            <strong>{selectedItem.municipality.name}</strong>
            <dl>
              <div><dt>Cadastros</dt><dd>{selectedItem.total}</dd></div>
              <div><dt>Recentes</dt><dd>{selectedItem.recent}</dd></div>
              <div><dt>Por 10 mil</dt><dd>{selectedItem.rate.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</dd></div>
              <div><dt>Pendentes</dt><dd>{selectedItem.pending}</dd></div>
            </dl>
          </section>
        )}
    </>
  );
}

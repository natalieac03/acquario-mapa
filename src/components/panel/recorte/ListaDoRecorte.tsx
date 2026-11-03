/** Lista dos municípios do recorte, com remoção por linha, compartilhar e exportar. */
import { ESTADO } from "../../../config/estado.ts";
import { Copy, Download, MapPin, ScanLine, X } from "lucide-react";
import { MAX_TERRITORIAL_SELECTION } from "../../../utils/selection";
import { formatInteger } from "../../../utils/electorate";
import type { VisaoDoRecorte } from "../SelectionPanel.tsx";

export function ListaDoRecorte({ visao }: { visao: VisaoDoRecorte }) {
  const { selectionIds, onSelect, onRemove, sortedMunicipalities, handleShare, handleExport } = visao;
  return (
    <>
            <section className="selection-list-section">
              <div className="territory-list-heading">
                <ScanLine size={15} />
                <strong>Municípios do recorte</strong>
                <span>
                  {selectionIds.length}/{MAX_TERRITORIAL_SELECTION}
                </span>
              </div>
              <div className="selection-list">
                {sortedMunicipalities.map((municipality) => (
                  <div className="selection-row" key={municipality.ibgeCode}>
                    <button
                      className="selection-row-main"
                      type="button"
                      onClick={() => onSelect(municipality.ibgeCode)}
                    >
                      <MapPin size={14} />
                      <span>
                        <strong>{municipality.name}</strong>
                        <small>
                          {formatInteger(municipality.electorate)} eleitores · #
                          {municipality.stateRank} {ESTADO.em}
                        </small>
                      </span>
                    </button>
                    <button
                      className="selection-row-remove"
                      type="button"
                      onClick={() => onRemove(municipality.ibgeCode)}
                      aria-label={`Remover ${municipality.name} do recorte`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <div className="selection-output-actions">
              <button type="button" onClick={() => void handleShare()}>
                <Copy size={15} />
                Copiar link
              </button>
              <button type="button" onClick={handleExport}>
                <Download size={15} />
                Baixar CSV
              </button>
            </div>
    </>
  );
}

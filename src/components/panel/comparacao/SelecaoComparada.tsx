/**
 * Lista dos municípios em comparação, com abrir e remover.
 */
import { ESTADO } from "../../../config/estado.ts";
import { MapPin, X } from "lucide-react";
import type { VisaoDaComparacao } from "../ComparisonPanel.tsx";

export function SelecaoComparada({ visao }: { visao: VisaoDaComparacao }) {
  const { municipalities, onSelect, onRemove } = visao;
  return (
    <>
            <div className="comparison-selection-list">
              {municipalities.map((municipality, index) => (
                <div
                  className={`comparison-selection comparison-selection--${index + 1}`}
                  key={municipality.ibgeCode}
                >
                  <button
                    className="comparison-selection-main"
                    type="button"
                    onClick={() => onSelect(municipality.ibgeCode)}
                  >
                    <MapPin size={15} />
                    <span>
                      <strong>{municipality.name}</strong>
                      <small>#{municipality.stateRank} {ESTADO.em}</small>
                    </span>
                  </button>
                  <button
                    className="comparison-remove"
                    type="button"
                    onClick={() => onRemove(municipality.ibgeCode)}
                    aria-label={`Remover ${municipality.name} da comparação`}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
    </>
  );
}

/** Leitura rápida do município aberto: posição relativa do eleitorado e biometria versus o estado. */
import { ESTADO } from "../../../config/estado.ts";
import { Lightbulb } from "lucide-react";
import { formatPercentagePoints } from "../../../utils/electorate";
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function LeituraRapida({ visao }: { visao: VisaoDoPerfil }) {
  const { topPercent, biometricsDifference, biometricsDirection } = visao;
  return (
    <>
        <section className="insight-section" aria-label="Leitura rápida">
          <div className="section-heading-inline">
            <Lightbulb size={15} />
            <strong>Leitura rápida</strong>
          </div>
          <div className="insight-list">
            <div>
              <span>Posição relativa</span>
              <strong>Entre os {topPercent}% maiores eleitorados {ESTADO.de}</strong>
            </div>
            <div>
              <span>Biometria versus estado</span>
              <strong>
                {formatPercentagePoints(Math.abs(biometricsDifference))}{" "}
                {biometricsDirection}
              </strong>
            </div>
          </div>
        </section>
    </>
  );
}

/** Perfil agregado do recorte: eleitorado, população e indicadores somados dos municípios. */
import { ESTADO } from "../../../config/estado.ts";
import { Accessibility, BookOpenCheck, Fingerprint, ScanLine, UserRound, UsersRound, Vote } from "lucide-react";
import { formatDecimal, formatInteger, formatPercent } from "../../../utils/electorate";
import type { VisaoDoRecorte } from "../SelectionPanel.tsx";

export function ResumoDoRecorte({ visao }: { visao: VisaoDoRecorte }) {
  const { summary } = visao;
  return (
    <>
            <section className="selection-summary" aria-label="Perfil agregado">
              <div className="selection-summary-primary">
                <span>Eleitorado reunido</span>
                <strong>{formatInteger(summary.electorate)}</strong>
                <small>{formatPercent(summary.stateSharePct)} {ESTADO.de}</small>
              </div>
              <div>
                <UsersRound size={15} />
                <span>População estimada · 2025</span>
                <strong>{formatInteger(summary.populationEstimate)}</strong>
              </div>
              <div>
                <Fingerprint size={15} />
                <span>Biometria</span>
                <strong>{formatPercent(summary.biometricsPct)}</strong>
              </div>
              <div>
                <Accessibility size={15} />
                <span>Deficiência</span>
                <strong>{formatPercent(summary.disabilityPct)}</strong>
              </div>
              <div>
                <UserRound size={15} />
                <span>Mulheres</span>
                <strong>{formatPercent(summary.femalePct)}</strong>
              </div>
              <div>
                <ScanLine size={15} />
                <span>Nome social</span>
                <strong>
                  {formatDecimal(summary.socialNamePerTenThousand)} / 10 mil
                </strong>
              </div>
              <div>
                <UsersRound size={15} />
                <span>População 16+ · 2022</span>
                <strong>
                  {summary.electoralPenetrationPct === null
                    ? "Sem dado"
                    : formatInteger(summary.population16Plus)}
                </strong>
              </div>
              <div>
                <Vote size={15} />
                <span>Penetração eleitoral</span>
                <strong>
                  {summary.electoralPenetrationPct === null
                    ? "Sem dado"
                    : formatPercent(summary.electoralPenetrationPct)}
                </strong>
              </div>
              <div>
                <BookOpenCheck size={15} />
                <span>Alfabetização 15+ · 2022</span>
                <strong>
                  {summary.literacyRatePct === null
                    ? "Sem dado"
                    : formatPercent(summary.literacyRatePct)}
                </strong>
              </div>
            </section>

            {summary.missingAgeCount > 0 && (
              <p className="comparison-note selection-note">
                {summary.missingAgeCount}{" "}
                {summary.missingAgeCount === 1
                  ? "município do recorte não possui"
                  : "municípios do recorte não possuem"}{" "}
                estrutura etária do Censo 2022 e ficam fora da população 16+ e da
                penetração eleitoral.
              </p>
            )}

            {summary.missingLiteracyCount > 0 && (
              <p className="comparison-note selection-note">
                {summary.missingLiteracyCount}{" "}
                {summary.missingLiteracyCount === 1
                  ? "município do recorte não possui"
                  : "municípios do recorte não possuem"}{" "}
                alfabetização do Censo 2022 e ficam fora da taxa agregada de
                alfabetização 15+.
              </p>
            )}

            {summary.largestMunicipality && (
              <div className="selection-highlight">
                <span>Maior eleitorado do grupo</span>
                <strong>{summary.largestMunicipality.name}</strong>
                <small>
                  {formatInteger(summary.largestMunicipality.electorate)} eleitores
                </small>
              </div>
            )}
    </>
  );
}

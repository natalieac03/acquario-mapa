/** Perfil demográfico do eleitorado do município: faixa etária mais numerosa e distribuição por gênero. */
import { formatInteger, formatPercent } from "../../../utils/electorate";
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function PerfilDemografico({ visao }: { visao: VisaoDoPerfil }) {
  const { metrics, femalePct, malePct, notInformedPct } = visao;
  return (
    <>
        <section className="demographic-section">
          <div className="demographic-heading">
            <span>Faixa etária mais numerosa</span>
            <strong>{metrics.topAgeGroup.label}</strong>
            <small>
              {formatInteger(metrics.topAgeGroup.electorate)} eleitores ·{" "}
              {formatPercent(metrics.topAgeGroup.percentage)}
            </small>
          </div>

          <div className="gender-summary">
            <div className="gender-header">
              <span>Distribuição por gênero</span>
              <small>cadastro eleitoral</small>
            </div>
            <div className="gender-bar" aria-hidden="true">
              <span
                className="gender-bar--female"
                style={{ width: `${femalePct}%` }}
              />
              <span
                className="gender-bar--male"
                style={{ width: `${malePct}%` }}
              />
              {notInformedPct > 0 && (
                <span
                  className="gender-bar--unknown"
                  style={{ width: `${notInformedPct}%` }}
                />
              )}
            </div>
            <div className="gender-labels">
              <span>Feminino {formatPercent(femalePct)}</span>
              <span>Masculino {formatPercent(malePct)}</span>
              {notInformedPct > 0 && (
                <span>Não informado {formatPercent(notInformedPct)}</span>
              )}
            </div>
          </div>
        </section>
    </>
  );
}

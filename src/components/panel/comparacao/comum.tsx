/**
 * Linha de métrica do quadro comparativo, com a barra relativa ao maior valor.
 */
import type { MunicipalityProfile } from "../../../types/electorate";

export type ComparisonMetricProps = {
  label: string;
  municipalities: MunicipalityProfile[];
  getValue: (municipality: MunicipalityProfile) => number | null;
  formatValue: (value: number | null) => string;
};

export function ComparisonMetric({
  label,
  municipalities,
  getValue,
  formatValue,
}: ComparisonMetricProps) {
  const maximum = Math.max(
    ...municipalities
      .map((municipality) => getValue(municipality))
      .filter((value): value is number => value !== null),
    1,
  );

  return (
    <section className="comparison-metric">
      <h3>{label}</h3>
      <div className="comparison-bars">
        {municipalities.map((municipality, index) => {
          const value = getValue(municipality);

          return (
            <div className="comparison-bar-row" key={municipality.ibgeCode}>
              <span className="comparison-bar-name">{municipality.name}</span>
              <div className="comparison-bar-track" aria-hidden="true">
                <span
                  className={`comparison-bar-fill comparison-bar-fill--${index + 1}`}
                  style={{
                    width: value === null ? "0%" : `${Math.max(3, (value / maximum) * 100)}%`,
                  }}
                />
              </div>
              <strong>{formatValue(value)}</strong>
            </div>
          );
        })}
      </div>
    </section>
  );
}

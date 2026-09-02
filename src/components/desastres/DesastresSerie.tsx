import type { DesastresSerieItem } from "../../types/desastres";

/**
 * Série temporal em barras horizontais, proporcionais ao maior ponto do
 * recorte. O `max` nunca é zero para a divisão não estourar num recorte vazio.
 */
export function DesastresSerie({ rows }: { rows: DesastresSerieItem[] }) {
  const max = Math.max(1, ...rows.map((row) => row.quantidade_registros));

  return (
    <section className="desastres-aba__secao">
      <h3 className="desastres-aba__secao-titulo">Série temporal</h3>
      <div className="desastres-bars">
        {rows.map((row) => (
          <div key={`${row.ano}-${row.mes ?? 0}`}>
            <span>
              {row.mes ? `${String(row.mes).padStart(2, "0")}/${row.ano}` : row.ano}
            </span>
            <i style={{ width: `${(row.quantidade_registros / max) * 100}%` }} />
            <strong>{row.quantidade_registros}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

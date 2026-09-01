import type { DesastresSerieItem } from "../../types/desastres";
export function DesastresSerie({ rows }: { rows: DesastresSerieItem[] }) { const max = Math.max(1, ...rows.map((r) => r.quantidade_registros));
  return <section><h3>Série temporal</h3><div className="desastres-bars">{rows.map((row) => <div key={`${row.ano}-${row.mes ?? 0}`}><span>{row.mes ? `${String(row.mes).padStart(2,"0")}/${row.ano}` : row.ano}</span><i style={{ width: `${row.quantidade_registros / max * 100}%` }} /><strong>{row.quantidade_registros}</strong></div>)}</div></section>;
}

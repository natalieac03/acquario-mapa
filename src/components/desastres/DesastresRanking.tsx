import type { DesastresMunicipio } from "../../types/desastres";
export function DesastresRanking({ rows, onSelect }: { rows: DesastresMunicipio[]; onSelect: (id: string) => void }) {
  return <section><h3>Ranking municipal</h3><ol className="desastres-ranking">{rows.slice(0, 10).map((row) =>
    <li key={row.municipio_ibge_codigo}><button onClick={() => onSelect(row.municipio_ibge_codigo)}><span>{row.municipio_nome}</span><strong>{row.valor === null ? "Sem dados" : new Intl.NumberFormat("pt-BR").format(Number(row.valor))}</strong></button></li>)}</ol></section>;
}

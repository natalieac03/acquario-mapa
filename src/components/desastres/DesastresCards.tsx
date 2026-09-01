import type { DesastresResumo } from "../../types/desastres";
const integer = new Intl.NumberFormat("pt-BR");
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export function DesastresCards({ resumo }: { resumo: DesastresResumo | null }) {
  if (!resumo) return null; const cards: Array<[string, string]> = [
    ["Registros municipais S2ID", integer.format(resumo.quantidade_registros)],
    ["Protocolos distintos", integer.format(resumo.quantidade_protocolos_distintos)],
    ["Municípios com registro", integer.format(resumo.municipios_com_registro)],
    ["Prejuízo oficial", resumo.prejuizo_total_fonte === null ? "Sem dados" : money.format(Number(resumo.prejuizo_total_fonte))],
  ]; return <section className="desastres-cards">{cards.map(([label, value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}</section>;
}

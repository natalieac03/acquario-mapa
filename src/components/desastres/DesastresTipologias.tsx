import type { DesastresDistribuicao } from "../../types/desastres";

/**
 * Distribuição por tipologia do S2ID. Mesma regra do ranking: mostra as dez
 * primeiras e declara de quantas.
 */

const LIMITE = 10;

export function DesastresTipologias({ rows }: { rows: DesastresDistribuicao[] }) {
  const visiveis = rows.slice(0, LIMITE);
  const total = rows.length;
  const contagem =
    total > visiveis.length
      ? `${visiveis.length} de ${total} tipologias`
      : `${total} ${total === 1 ? "tipologia" : "tipologias"}`;

  return (
    <section className="desastres-aba__secao">
      <h3 className="desastres-aba__secao-titulo">Tipologias · {contagem}</h3>
      <ul className="desastres-list">
        {visiveis.map((row) => (
          <li key={row.tipologia_codigo ?? row.grupo_desastre}>
            <span>{row.tipologia_descricao ?? row.grupo_desastre ?? "Não informado"}</span>
            <strong>{row.quantidade_registros}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

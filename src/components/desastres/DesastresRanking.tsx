import type { DesastresMunicipio } from "../../types/desastres";

/**
 * Municípios com mais registros no recorte, do maior para o menor.
 *
 * A lista mostra os dez primeiros e DIZ de quantos — a versão anterior
 * cortava em dez calada, e dez de doze lê igual a dez de quatrocentos.
 */

const LIMITE = 10;

const inteiro = new Intl.NumberFormat("pt-BR");

export function DesastresRanking({
  rows,
  onSelect,
}: {
  rows: DesastresMunicipio[];
  onSelect: (id: string) => void;
}) {
  const visiveis = rows.slice(0, LIMITE);
  const total = rows.length;
  const contagem =
    total > visiveis.length
      ? `${visiveis.length} de ${total} municípios`
      : `${total} ${total === 1 ? "município" : "municípios"}`;

  return (
    <section className="desastres-aba__secao">
      <h3 className="desastres-aba__secao-titulo">Ranking municipal · {contagem}</h3>
      <ol className="desastres-ranking">
        {visiveis.map((row, indice) => (
          <li key={row.municipio_ibge_codigo}>
            <button type="button" onClick={() => onSelect(row.municipio_ibge_codigo)}>
              <span className="desastres-ranking__posicao">{indice + 1}</span>
              <span className="desastres-ranking__nome">{row.municipio_nome}</span>
              <strong className="desastres-ranking__valor">
                {row.valor === null ? "Sem dados" : inteiro.format(Number(row.valor))}
              </strong>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

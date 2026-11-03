import { useEffect, useState } from "react";
import type { DesastresMunicipio } from "../../types/desastres";

/**
 * Ranking municipal COMPLETO do recorte, do maior para o menor.
 *
 * Mostrava dez e parava. Dez era o teto de uma coluna de 360px, não uma
 * decisão sobre o dado: o recorte devolve o estado inteiro, e a pergunta que
 * traz alguém a esta tela ("onde meu município está nessa lista?") não tem
 * resposta em dez linhas. Agora a lista é a lista, entregue em páginas de
 * `PAGINA` para não montar centenas de linhas de uma vez, e o cabeçalho diz
 * sempre quantas estão à vista de quantas existem — porque "12 de 12" e
 * "12 de 400" descrevem recortes muito diferentes e antes liam igual.
 *
 * A posição no ranking é a do RECORTE INTEIRO, não a da página: a linha 43
 * continua sendo a 43ª mesmo quando é a terceira visível depois de expandir.
 */

const PAGINA = 25;

const inteiro = new Intl.NumberFormat("pt-BR");

export function DesastresRanking({
  rows,
  onSelect,
}: {
  rows: DesastresMunicipio[];
  onSelect: (id: string) => void;
}) {
  const [visiveis, setVisiveis] = useState(PAGINA);

  /*
    Trocar o recorte devolve a lista ao começo. Sem isto, quem expandiu até 200
    municípios e depois filtrou por um mês continuaria com a janela aberta em
    200 — e a contagem do cabeçalho passaria a descrever uma lista que o novo
    recorte nem tem.
  */
  useEffect(() => {
    setVisiveis(PAGINA);
  }, [rows]);

  const total = rows.length;
  const mostrados = Math.min(visiveis, total);
  const restantes = total - mostrados;
  const contagem =
    restantes > 0
      ? `${inteiro.format(mostrados)} de ${inteiro.format(total)} municípios`
      : `${inteiro.format(total)} ${total === 1 ? "município" : "municípios"}`;

  return (
    <section className="desastres-aba__secao">
      <h3 className="desastres-aba__secao-titulo">Ranking municipal · {contagem}</h3>
      <ol className="desastres-ranking">
        {rows.slice(0, mostrados).map((row, indice) => (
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

      {restantes > 0 && (
        <div className="desastres-ranking__mais">
          <button type="button" onClick={() => setVisiveis((atual) => atual + PAGINA)}>
            Mostrar mais {inteiro.format(Math.min(PAGINA, restantes))}
          </button>
          {restantes > PAGINA && (
            <button
              type="button"
              className="desastres-ranking__todos"
              onClick={() => setVisiveis(total)}
            >
              Ver os {inteiro.format(total)}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

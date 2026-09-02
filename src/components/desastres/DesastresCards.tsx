import type { DesastresResumo } from "../../types/desastres";

/**
 * Os quatro absolutos do recorte, em cartões.
 *
 * O prejuízo sai COMPACTO ("R$ 12,3 bi") com o valor exato no `title`. Por
 * extenso ele estourava a largura do painel e o cartão saía cortado — um
 * número truncado é pior que nenhum, porque parece um número. Compacto na
 * vitrine, exato ao passar o mouse: nada se perde.
 */

const inteiro = new Intl.NumberFormat("pt-BR");

const moedaCompacta = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

const moedaExata = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

type Cartao = { rotulo: string; valor: string; exato?: string };

export function DesastresCards({ resumo }: { resumo: DesastresResumo | null }) {
  if (!resumo) return null;

  // Prejuízo ausente continua "Sem dados" — nunca R$ 0,00. Zero é um valor
  // apurado; ausência é a fonte não ter informado, e as duas coisas não podem
  // sair com a mesma cara.
  const prejuizo: Cartao =
    resumo.prejuizo_total_fonte === null
      ? { rotulo: "Prejuízo oficial", valor: "Sem dados" }
      : {
          rotulo: "Prejuízo oficial",
          valor: moedaCompacta.format(Number(resumo.prejuizo_total_fonte)),
          exato: moedaExata.format(Number(resumo.prejuizo_total_fonte)),
        };

  const cartoes: Cartao[] = [
    { rotulo: "Registros municipais S2ID", valor: inteiro.format(resumo.quantidade_registros) },
    {
      rotulo: "Protocolos distintos",
      valor: inteiro.format(resumo.quantidade_protocolos_distintos),
    },
    { rotulo: "Municípios com registro", valor: inteiro.format(resumo.municipios_com_registro) },
    prejuizo,
  ];

  return (
    <section className="desastres-cards">
      {cartoes.map((cartao) => (
        <article key={cartao.rotulo}>
          <span>{cartao.rotulo}</span>
          <strong title={cartao.exato}>{cartao.valor}</strong>
        </article>
      ))}
    </section>
  );
}

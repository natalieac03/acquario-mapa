/**
 * Cartões de resumo de um pleito: aba lateral da candidata, janela de
 * Estatísticas e sumário do relatório exportado.
 *
 * A régua (municipal x estadual) e o texto de cada cartão moram em
 * `buildContestCards`; este componente só desenha o que o motor decidiu.
 * `className` é "candidate-cards" na barra lateral e "stats-cards" na janela.
 * Resultado de urna não aparece aqui: quem mostra é o gráfico de trajetória.
 */
import type { CandidateContest } from "../types/candidate/index.ts";
import { buildContestCards } from "../utils/candidateStats/index.ts";

export function ContestCards({
  contest,
  className = "candidate-cards",
  cardClassName,
}: {
  contest: CandidateContest;
  className?: string;
  cardClassName?: string;
}) {
  return (
    <section className={className} aria-label="Resumo do pleito">
      {buildContestCards(contest).map((card) => (
        <div className={cardClassName} key={card.titulo}>
          <span>{card.titulo}</span>
          <strong>{card.valor}</strong>
          <small>{card.nota}</small>
        </div>
      ))}
    </section>
  );
}

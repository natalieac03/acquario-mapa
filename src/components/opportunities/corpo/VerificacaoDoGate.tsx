/** Vista do gate da janela Oportunidades: o que foi medido contra o exigido. */
import { classe } from "../comum.ts";
import type { VisaoDoCorpo } from "../CorpoDasOportunidades.tsx";

export function VerificacaoDoGate({ visao }: { visao: VisaoDoCorpo }) {
  const { gate } = visao;
  return (
    <>
            <section>
              <h3 className={classe("opportunities-titulo")}>
                {gate.aprovado
                  ? "Perfis e modelo: aprovados nos critérios"
                  : "Perfis e modelo: não exibidos"}
              </h3>
              <p className={classe("stats-lede")}>{gate.resumo}</p>
              <ul className={classe("panel-gate-checks")}>
                {gate.verificacoes.map((verificacao) => (
                  <li
                    key={verificacao.nome}
                    className={classe(verificacao.aprovado ? "is-ok" : "is-fail")}
                  >
                    <strong>{verificacao.nome}</strong>
                    <span>
                      medido {verificacao.medido} · exigido {verificacao.exigido}
                    </span>
                    <small>{verificacao.significado}</small>
                  </li>
                ))}
              </ul>
              {!gate.aprovado && (
                <p className={classe("panel-gate-note")}>
                  A classificação por regra não depende de clusterização
                  nem de modelo — ela continua válida e é o que os tipos
                  ao lado mostram.
                </p>
              )}
            </section>
    </>
  );
}

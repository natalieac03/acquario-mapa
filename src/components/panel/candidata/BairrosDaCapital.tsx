/**
 * Bairros da capital no pleito em detalhe e a comparação entre pleitos do mesmo cargo.
 *
 * - A lista de bairros usa o mesmo rótulo de cargo da comparação abaixo.
 * - Cargo com um pleito só: a frase substitui a comparação, porque comparar com outro
 *   cargo mostraria variação que não mede nada.
 * - As duas séries são do MESMO tom (antes claro, depois cheio): rampa ordinal de 2
 *   passos, não duas identidades.
 */
import { ESTADO } from "../../../config/estado.ts";
import { Building2 } from "lucide-react";
import { formatInteger } from "../../../utils/electorate";
import { percentual } from "../../../utils/format";
import type { VisaoDaCandidata } from "../CandidatePanel.tsx";

export function BairrosDaCapital({ visao }: { visao: VisaoDaCandidata }) {
  const { contest, bairrosAtuais, comparacao, cargoComparado, pleitoUnicoComBairros, comparacaoBairros, maxComparacao } = visao;
  return (
    <>
        {(bairrosAtuais || comparacaoBairros || pleitoUnicoComBairros) && (
          <section
            className="insight-section candidate-bairros"
            aria-label={`Bairros de ${ESTADO.capital.nome}`}
          >
            <div className="section-heading-inline">
              <Building2 size={14} />
              <strong>Bairros de {ESTADO.capital.nome}</strong>
            </div>

            {bairrosAtuais && (
              <div className="candidate-bairro-list">
                <p className="candidate-bairro-caption">
                  Top {bairrosAtuais.length} bairros no pleito selecionado (
                  {contest.electionYear} · {cargoComparado}).
                </p>
                {bairrosAtuais.map((row) => (
                  <div className="candidate-bairro-row" key={row.bairro}>
                    <span className="candidate-bairro-name">{row.bairro}</span>
                    <em>{formatInteger(row.votos)}</em>
                  </div>
                ))}
                {contest.votosSemLocalDeVotacao > 0 && (
                  <p className="candidate-bairro-caption">
                    {formatInteger(contest.votosSemLocalDeVotacao)} votos vieram
                    de seções sem local no cadastro do TSE e ficam fora do recorte
                    por bairro.
                  </p>
                )}
              </div>
            )}

            {!bairrosAtuais && (
              <p className="candidate-bairro-caption">
                O pleito selecionado não tem recorte por bairro (o TSE não
                publicou o cadastro de locais daquele ano).
                {comparacao
                  ? ` A comparação abaixo usa os outros pleitos de ${cargoComparado}.`
                  : ""}
              </p>
            )}

            {pleitoUnicoComBairros && (
              <p className="candidate-bairro-caption">
                Só há um pleito de {cargoComparado} com recorte por bairro (
                {pleitoUnicoComBairros.electionYear}) — não há com o que comparar.
                A comparação só junta pleitos do mesmo cargo: disputar a
                prefeitura e disputar uma cadeira legislativa são corridas
                diferentes.
              </p>
            )}

            {comparacaoBairros && comparacao && (
              <div className="candidate-bairro-compare">
                <p className="candidate-bairro-caption">
                  Onde a votação cresceu na capital entre pleitos de{" "}
                  {cargoComparado}: {comparacao.anterior.electionYear} →{" "}
                  {comparacao.recente.electionYear}, variação sobre{" "}
                  {comparacao.anterior.electionYear}.
                </p>
                <div className="candidate-bairro-legend" aria-hidden="true">
                  <span>
                    <i className="candidate-swatch candidate-swatch--anterior" />
                    {comparacao.anterior.electionYear} · {cargoComparado}
                  </span>
                  <span>
                    <i className="candidate-swatch candidate-swatch--recente" />
                    {comparacao.recente.electionYear} · {cargoComparado}
                  </span>
                </div>
                {comparacaoBairros.map((row) => (
                  <div className="candidate-bairro-pair" key={row.bairro}>
                    <span className="candidate-bairro-name">{row.bairro}</span>
                    <span className="candidate-bairro-values">
                      <em>
                        {row.votosAnterior !== null
                          ? formatInteger(row.votosAnterior)
                          : "—"}{" "}
                        →{" "}
                        {row.votosRecente !== null
                          ? formatInteger(row.votosRecente)
                          : "—"}
                      </em>
                      <strong>
                        {row.variacaoPct !== null
                          ? percentual(row.variacaoPct, { sinal: true })
                          : row.votosAnterior === null
                            ? "novo"
                            : "sem base"}
                      </strong>
                    </span>
                    <span className="candidate-bairro-bars" aria-hidden="true">
                      <span
                        className="candidate-bairro-bar candidate-bairro-bar--anterior"
                        style={{
                          width: `${((row.votosAnterior ?? 0) / maxComparacao) * 100}%`,
                        }}
                      />
                      <span
                        className="candidate-bairro-bar candidate-bairro-bar--recente"
                        style={{
                          width: `${((row.votosRecente ?? 0) / maxComparacao) * 100}%`,
                        }}
                      />
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
    </>
  );
}

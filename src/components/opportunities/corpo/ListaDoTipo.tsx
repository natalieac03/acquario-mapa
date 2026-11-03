/**
 * Lista de territórios de um tipo de oportunidade. O lift fica numa calha
 * numérica à esquerda: é o número que decide, então alinha a lista inteira e
 * fica escaneável de cima a baixo.
 */
import { ChevronDown, MapPin, TriangleAlert } from "lucide-react";
import { findSimilarTerritories } from "../../../utils/territoryFeatures.ts";
import { BarraDeLift } from "../BarraDeLift.tsx";
import { SEM_DADO, classe, comoFrase, numero, primeiroPorIbge } from "../comum.ts";
import type { VisaoDoCorpo } from "../CorpoDasOportunidades.tsx";

export function ListaDoTipo({ visao }: { visao: VisaoDoCorpo }) {
  const { territorioExpandido, setTerritorioExpandido, atual, insumos, similaridades, matriz, filtrosAtivos, tipoAtivo, detalhe } = visao;
  const metricasPorIbge = primeiroPorIbge(atual.territorios);
  return (
    <>
              {tipoAtivo && !insumos[tipoAtivo].disponivel ? (
                <div className={classe("opportunities-sem-insumo")}>
                  <p>
                    <TriangleAlert size={14} aria-hidden />
                    <strong>Este tipo não pôde ser calculado.</strong>
                  </p>
                  <p>{insumos[tipoAtivo].motivo}</p>
                  <p className={classe("opportunities-sem-insumo__nota")}>
                    Isso não é o mesmo que “nenhum município se
                    enquadra”. Não há como avaliar, então nenhuma
                    conclusão sobre estes territórios sai daqui — nem
                    positiva, nem negativa.
                  </p>
                </div>
              ) : detalhe.length === 0 ? (
                <p className={classe("panel-empty")}>
                  {filtrosAtivos
                    ? "Nenhum território deste tipo passa nos filtros. Afrouxe a similaridade mínima no painel ao lado."
                    : "Nenhum território caiu neste tipo neste pleito."}
                </p>
              ) : (
                <ul className={classe("opportunity-list")}>
                  {detalhe.map((item) => {
                    const metricas = metricasPorIbge.get(item.ibgeCode);
                    const similaridade = similaridades.get(item.ibgeCode) ?? null;
                    const expandido = territorioExpandido === item.ibgeCode;
                    const lift = metricas?.lift ?? null;

                    return (
                      <li key={item.ibgeCode} className={classe("opportunity-item")}>
                        <div className={classe("opportunity-item__lift")}>
                          <strong>{numero(lift, 2)}</strong>
                          <BarraDeLift lift={lift} />
                          <small>lift vs. estado</small>
                        </div>

                        <div className={classe("opportunity-item__corpo")}>
                          <p className={classe("opportunity-item__nome")}>
                            <MapPin size={13} aria-hidden />
                            {item.nome}
                          </p>
                          <p className={classe("opportunity-explanation")}>
                            {comoFrase(item.motivo || item.explicacao)}
                          </p>

                          <dl className={classe("opportunity-metrics")}>
                            <div>
                              <dt>Votos</dt>
                              <dd>
                                {metricas?.votos.toLocaleString("pt-BR") ?? SEM_DADO}
                              </dd>
                            </div>
                            <div>
                              <dt>No bloco</dt>
                              <dd>
                                {metricas?.participacaoNoBloco != null
                                  ? `${numero(metricas.participacaoNoBloco * 100, 1)}%`
                                  : SEM_DADO}
                              </dd>
                            </div>
                            <div>
                              <dt>Similaridade</dt>
                              <dd>
                                {similaridade !== null
                                  ? `${numero(similaridade, 0)}%`
                                  : SEM_DADO}
                              </dd>
                            </div>
                          </dl>

                          {item.avisos.length > 0 && (
                            <ul className={classe("opportunity-warnings")}>
                              {item.avisos.map((aviso) => (
                                <li key={aviso}>
                                  <TriangleAlert size={12} aria-hidden /> {aviso}
                                </li>
                              ))}
                            </ul>
                          )}

                          <button
                            type="button"
                            className={classe("opportunity-item__toggle")}
                            onClick={() =>
                              setTerritorioExpandido(
                                expandido ? null : item.ibgeCode,
                              )
                            }
                            aria-expanded={expandido}
                          >
                            <ChevronDown
                              size={13}
                              aria-hidden
                              className={classe(expandido ? "is-aberto" : undefined)}
                            />
                            {expandido
                              ? "Ocultar territórios de perfil parecido"
                              : "Ver territórios de perfil parecido"}
                          </button>

                          {expandido && (
                            <div className={classe("opportunity-similars")}>
                              <ul>
                                {findSimilarTerritories(item.ibgeCode, matriz, {
                                  limite: 5,
                                }).map((similar) => (
                                  <li key={similar.ibgeCode}>
                                    <span className={classe("opportunity-similars__topo")}>
                                      <span className={classe("opportunity-similars__nome")}>
                                        {similar.nome}
                                      </span>
                                      <span>
                                        {numero(similar.similaridade, 0)}% ·{" "}
                                        {similar.featuresComparadas} variáveis
                                      </span>
                                    </span>
                                    <small>
                                      Aproxima:{" "}
                                      {similar.aproximam
                                        .map((d) => d.label)
                                        .join(", ")}
                                      . Afasta:{" "}
                                      {similar.afastam
                                        .map((d) => d.label)
                                        .join(", ")}
                                      .
                                    </small>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
    </>
  );
}

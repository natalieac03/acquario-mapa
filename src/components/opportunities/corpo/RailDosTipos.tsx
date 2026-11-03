/**
 * Rail dos tipos de oportunidade, com contagem e barra proporcional (a forma
 * da carteira inteira: qual tipo concentra território e qual é resíduo).
 * Tipo sem insumo continua clicável, porque o painel da direita explica o que
 * falta, e mostra palavra em vez de "0": "0" afirma que a busca aconteceu e não
 * achou nada, e as duas leituras levam a decisões opostas.
 */
import { BookOpen, Info, ShieldCheck, Target } from "lucide-react";
import { TIPOS } from "../../../utils/opportunityTypes.ts";
import { TIPOS_ORDENADOS, classe } from "../comum.ts";
import type { VisaoDoCorpo } from "../CorpoDasOportunidades.tsx";

export function RailDosTipos({ visao }: { visao: VisaoDoCorpo }) {
  const { vista, setVista, similaridadeMinima, setSimilaridadeMinima, somenteComAviso, setSomenteComAviso, setTerritorioExpandido, insumos, gate, contagens, maiorContagem, totalFiltrado, totalClassificado, filtrosAtivos, tipoAtivo } = visao;
  return (
    <>
        <nav
          className={classe("stats-nav opportunities-nav")}
          aria-label="Tipos de oportunidade"
        >
          <p className={classe("stats-nav__group")}>
            <Target size={12} aria-hidden />
            Tipos de oportunidade
          </p>

          {TIPOS_ORDENADOS.map((tipoId) => {
            const total = contagens.get(tipoId) ?? 0;
            const ativo = tipoAtivo === tipoId;
            const insumo = insumos[tipoId];
            return (
              <button
                key={tipoId}
                type="button"
                className={classe(
                  [
                    "stats-nav__item",
                    "opportunities-nav__item",
                    ativo ? "stats-nav__item--active" : "",
                    insumo.disponivel ? "" : "opportunities-nav__item--sem-insumo",
                  ]
                    .filter(Boolean)
                    .join(" ")
                )}
                onClick={() => {
                  setVista({ tipo: tipoId });
                  setTerritorioExpandido(null);
                }}
                aria-current={ativo ? "true" : undefined}
              >
                <span className={classe("opportunities-nav__linha")}>
                  <span className={classe("opportunities-nav__rotulo")}>
                    {TIPOS[tipoId].label}
                  </span>
                  <span className={classe("opportunities-nav__total")}>
                    {insumo.disponivel ? total : "sem insumo"}
                  </span>
                </span>
                <span className={classe("opportunities-nav__barra")} aria-hidden>
                  <span
                    style={{
                      width: insumo.disponivel
                        ? `${(total / maiorContagem) * 100}%`
                        : "0%",
                    }}
                  />
                </span>
              </button>
            );
          })}

          <p className={classe("stats-nav__group")}>
            <Info size={12} aria-hidden />
            Filtros
          </p>

          <div className={classe("opportunities-filtros")}>
            <label>
              <span>
                Similaridade mínima
                <strong>{similaridadeMinima}%</strong>
              </span>
              <input
                type="range"
                min={0}
                max={95}
                step={5}
                value={similaridadeMinima}
                onChange={(evento) =>
                  setSimilaridadeMinima(Number(evento.target.value))
                }
              />
            </label>
            <label className={classe("opportunities-filtros__checkbox")}>
              <input
                type="checkbox"
                checked={somenteComAviso}
                onChange={(evento) => setSomenteComAviso(evento.target.checked)}
              />
              <span>Só com ressalva metodológica</span>
            </label>
            {filtrosAtivos && (
              <button
                type="button"
                className={classe("opportunities-filtros__limpar")}
                onClick={() => {
                  setSimilaridadeMinima(0);
                  setSomenteComAviso(false);
                }}
              >
                Limpar filtros · {totalFiltrado} de {totalClassificado}
              </button>
            )}
          </div>

          <p className={classe("stats-nav__group")}>
            <ShieldCheck size={12} aria-hidden />
            Método
          </p>

          <button
            type="button"
            className={classe(
              vista === "gate"
                ? "stats-nav__item stats-nav__item--active"
                : "stats-nav__item"
            )}
            onClick={() => setVista("gate")}
          >
            <span
              className={classe(
                gate.aprovado
                  ? "opportunities-chip is-ok"
                  : "opportunities-chip is-fail"
              )}
              aria-hidden
            />
            Perfis e modelo
            <span>{gate.aprovado ? "aprovados" : "não exibidos"}</span>
          </button>

          <button
            type="button"
            className={classe(
              vista === "metodo"
                ? "stats-nav__item stats-nav__item--active"
                : "stats-nav__item"
            )}
            onClick={() => setVista("metodo")}
          >
            <BookOpen size={13} aria-hidden />
            Limiares e fontes
          </button>
        </nav>
    </>
  );
}

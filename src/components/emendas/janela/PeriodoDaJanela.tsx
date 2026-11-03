/**
 * Seletor de período da janela de emendas. Fica no topo, antes de qualquer número: a
 * janela temporal muda TODOS os valores da tela. "Série completa" alcança 2010.
 */
import { JANELAS } from "../../../hooks/useEmendas";
import { classe } from "../comumDaJanela.ts";
import type { VisaoDaJanela } from "../EmendasWindow.tsx";

export function PeriodoDaJanela({ visao }: { visao: VisaoDaJanela }) {
  const { janela, setJanela } = visao;
  return (
    <>
        <div className={classe("emendas-janela")} role="group" aria-label="Período">
          {JANELAS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={classe(janela === item.id ? "is-active" : "")}
              onClick={() => setJanela(item.id)}
              aria-pressed={janela === item.id}
            >
              {item.rotulo}
            </button>
          ))}
        </div>
    </>
  );
}

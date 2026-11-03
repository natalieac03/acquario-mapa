/** Seletor de período da camada de emendas. */
import { JANELAS } from "../../../hooks/useEmendas";
import type { VisaoDaAba } from "../../EmendasTab.tsx";

export function PeriodoDasEmendas({ visao }: { visao: VisaoDaAba }) {
  const { controller, state } = visao;
  return (
    <>
        <div className="emendas-aba__grupo" role="group" aria-label="Período">
          {JANELAS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={state.janela === item.id ? "is-active" : ""}
              onClick={() => controller.setJanela(item.id)}
            >
              {item.rotulo}
            </button>
          ))}
        </div>
    </>
  );
}

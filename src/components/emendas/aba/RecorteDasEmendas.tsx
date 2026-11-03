/** Seletor de recorte da camada de emendas. */
import type { VisaoDaAba } from "../../EmendasTab.tsx";

export function RecorteDasEmendas({ visao }: { visao: VisaoDaAba }) {
  const { controller, state } = visao;
  return (
    <>
        <div className="emendas-aba__grupo" role="group" aria-label="Recorte">
          <button
            type="button"
            className={state.modo === "geral" ? "is-active" : ""}
            onClick={() => controller.setModo("geral")}
          >
            Geral
          </button>
          <button
            type="button"
            className={state.modo === "partido" ? "is-active" : ""}
            onClick={() => controller.setModo("partido")}
          >
            Por partido
          </button>
          <button
            type="button"
            className={state.modo === "parlamentar" ? "is-active" : ""}
            onClick={() => controller.setModo("parlamentar")}
          >
            Por parlamentar
          </button>
        </div>
    </>
  );
}

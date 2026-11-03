/**
 * Seletores do recorte da camada de emendas (partido ou parlamentar, conforme o modo).
 */
import { MOEDA_COMPACTA } from "./comum.tsx";
import type { VisaoDaAba } from "../../EmendasTab.tsx";

export function SeletoresDoRecorte({ visao }: { visao: VisaoDaAba }) {
  const { controller, state, partidos, parlamentares } = visao;
  return (
    <>
        {state.modo === "partido" && (
          <label className="emendas-aba__seletor">
            Partido
            <select
              value={state.partido ?? ""}
              onChange={(evento) => controller.setPartido(evento.target.value || null)}
            >
              <option value="">Escolha um partido…</option>
              {partidos.map((item) => (
                <option key={item.partido} value={item.partido}>
                  {item.partido} · {MOEDA_COMPACTA.format(Number(item.valor_emendas))}
                </option>
              ))}
            </select>
          </label>
        )}

        {state.modo === "parlamentar" && (
          <label className="emendas-aba__seletor">
            Parlamentar
            <select
              value={state.parlamentar ?? ""}
              onChange={(evento) => controller.setParlamentar(evento.target.value || null)}
            >
              <option value="">Escolha um parlamentar…</option>
              {parlamentares.map((item) => (
                <option key={item.nome_parlamentar} value={item.nome_parlamentar ?? ""}>
                  {item.nome_parlamentar} ·{" "}
                  {MOEDA_COMPACTA.format(Number(item.valor_emendas))}
                </option>
              ))}
            </select>
          </label>
        )}
    </>
  );
}

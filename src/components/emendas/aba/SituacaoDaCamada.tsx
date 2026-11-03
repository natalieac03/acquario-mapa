/**
 * Situação da camada de emendas: carregando, erro, ou resumo e ranking.
 *
 * O resumo e o ranking só existem quando existe DADO: sob erro, "0 municípios ·
 * R$ 0" afirmaria um total que ninguém calculou, e zero com cara de dado é pior
 * que erro declarado.
 */
import { MOEDA_COMPACTA } from "./comum.tsx";
import type { VisaoDaAba } from "../../EmendasTab.tsx";

export function SituacaoDaCamada({ visao }: { visao: VisaoDaAba }) {
  const { state, model, carregando, erro } = visao;
  return (
    <>
        {erro && (
          <p className="emendas-aba__erro" role="alert">
            {erro}
          </p>
        )}

        {!erro && !carregando && model.municipios > 0 && (
          <p className="emendas-aba__resumo">
            {model.municipios} municípios no recorte ·{" "}
            {MOEDA_COMPACTA.format(model.total)} no total. Municípios em cinza não
            receberam emendas neste recorte — o que, num recorte partidário, é
            informação, não ausência de dado.
          </p>
        )}
        {!erro && !carregando && model.municipios === 0 && (
          <p className="emendas-aba__resumo">
            {state.modo === "partido" && !state.partido
              ? "Escolha um partido para pintar o mapa."
              : state.modo === "parlamentar" && !state.parlamentar
                ? "Escolha um parlamentar para pintar o mapa."
                : "Nenhum município recebeu emendas neste recorte."}
          </p>
        )}
    </>
  );
}

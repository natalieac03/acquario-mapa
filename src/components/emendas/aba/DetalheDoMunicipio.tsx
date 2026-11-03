/**
 * Detalhe do município selecionado na aba de emendas. Município selecionado manda na
 * aba: o recorte municipal vem primeiro, com o máximo que o warehouse sabe dele
 * (total, posição, composição por partido e quem destinou). O estado continua logo
 * abaixo, com título dizendo que é estado: comparar os dois é metade do valor.
 */
import { SEM_LEGENDA, rotularPartido } from "../../../hooks/useEmendas";
import { RoscaComposicao } from "../RoscaComposicao";
import { MOEDA_COMPACTA } from "./comum.tsx";
import type { VisaoDaAba } from "../../EmendasTab.tsx";

export function DetalheDoMunicipio({ visao }: { visao: VisaoDaAba }) {
  const { controller, municipioNome, erro, detalheMunicipio } = visao;
  return (
    <>
        {!erro && detalheMunicipio && (
          <section className="emendas-aba__secao emendas-aba__municipio">
            <h4>{municipioNome ?? "Município selecionado"}</h4>
            <p className="emendas-aba__municipio-total">
              <strong>{MOEDA_COMPACTA.format(detalheMunicipio.total)}</strong>
              <span>
                {detalheMunicipio.quantidade} emendas
                {detalheMunicipio.posicao
                  ? ` · ${detalheMunicipio.posicao}º do estado no recorte`
                  : ""}
              </span>
            </p>
            {detalheMunicipio.partidos.length > 0 && (
              <RoscaComposicao
                colorirPorPartido
                fatias={detalheMunicipio.partidos.map((item) => ({
                  chave: item.partido,
                  rotulo: rotularPartido(item.partido),
                  valor: Number(item.valor_emendas),
                  neutra: SEM_LEGENDA.has(item.partido),
                }))}
                aoSelecionar={controller.setPartido}
              />
            )}
            {detalheMunicipio.parlamentares.length > 0 && (
              <ol className="emendas-aba__autores">
                {detalheMunicipio.parlamentares.slice(0, 8).map((item) => (
                  <li key={`${item.nome_parlamentar}-${item.tipo_parlamentar}`}>
                    <span className="emendas-aba__autor-nome">
                      {item.nome_parlamentar ?? "Não informado"}
                    </span>
                    <span className="emendas-aba__autor-partido">
                      {rotularPartido(item.partido)}
                    </span>
                    <span className="emendas-aba__autor-valor">
                      {MOEDA_COMPACTA.format(Number(item.valor_emendas))}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
    </>
  );
}

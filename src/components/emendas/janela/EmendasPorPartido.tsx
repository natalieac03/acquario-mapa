/**
 * Emendas por partido, na janela. A proporção é dentro do recorte exibido, não do
 * estado: o denominador precisa ser o mesmo que a lista soma.
 */
import { RoscaComposicao } from "../RoscaComposicao";
import { SEM_LEGENDA, rotularPartido, type EmendaPartido } from "../../../hooks/useEmendas";
import { classe, moeda, porcentagem } from "../comumDaJanela.ts";
import type { VisaoDaJanela } from "../EmendasWindow.tsx";

export function EmendasPorPartido({ visao }: { visao: VisaoDaJanela }) {
  const { municipioNome, recorteMunicipal, partidos, totalDoRecorte } = visao;
  return (
    <>
        <section className={classe("emendas-secao")}>
          <h3>
            Por partido{" "}
            {recorteMunicipal && municipioNome ? `· ${municipioNome}` : "· estado"}
          </h3>
          <RoscaComposicao
            colorirPorPartido
            fatias={partidos.map((item) => ({
              chave: item.partido,
              rotulo: rotularPartido(item.partido),
              valor: Number(item.valor_emendas),
              neutra: SEM_LEGENDA.has(item.partido),
            }))}
          />
          <ol className={classe("emendas-barras")}>
            {partidos.map((item: EmendaPartido) => (
              <li
                key={item.partido}
                className={classe(SEM_LEGENDA.has(item.partido) ? "is-sem-legenda" : "")}
              >
                <span className={classe("emendas-barras__rotulo")}>{rotularPartido(item.partido)}</span>
                <span
                  className={classe("emendas-barras__trilho")}
                  aria-hidden
                  style={{
                    ["--fatia" as string]: `${
                      totalDoRecorte
                        ? (100 * Number(item.valor_emendas)) / totalDoRecorte
                        : 0
                    }%`,
                  }}
                />
                <span className={classe("emendas-barras__valor")}>
                  {moeda(item.valor_emendas)}
                  <small>{porcentagem(item.valor_emendas, totalDoRecorte)}</small>
                </span>
              </li>
            ))}
          </ol>
        </section>
    </>
  );
}

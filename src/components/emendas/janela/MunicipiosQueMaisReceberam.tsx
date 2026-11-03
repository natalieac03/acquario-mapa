/**
 * Municípios que mais receberam, na janela. A rosca mostra os oito maiores mais um
 * agregado (246 fatias seriam ruído); o "demais municípios" mantém a soma fechando
 * com o total do estado.
 */
import { RoscaComposicao } from "../RoscaComposicao";
import { NUMERO, classe, moeda } from "../comumDaJanela.ts";
import type { VisaoDaJanela } from "../EmendasWindow.tsx";

export function MunicipiosQueMaisReceberam({ visao }: { visao: VisaoDaJanela }) {
  const { municipios, maiorValorMunicipio } = visao;
  return (
    <>
        <section className={classe("emendas-secao")}>
          <h3>Municípios que mais receberam</h3>
          <RoscaComposicao
            maximoNaLegenda={9}
            fatias={[
              ...municipios.slice(0, 8).map((item) => ({
                chave: item.cod_municipio_ibge,
                rotulo: item.municipio_proponente,
                valor: Number(item.valor_emendas),
              })),
              ...(municipios.length > 8
                ? [
                    {
                      chave: "demais",
                      rotulo: `Demais ${municipios.length - 8} municípios`,
                      valor: municipios
                        .slice(8)
                        .reduce((soma, item) => soma + Number(item.valor_emendas), 0),
                      neutra: true,
                    },
                  ]
                : []),
            ]}
          />
          <ol className={classe("emendas-ranking")}>
            {municipios.slice(0, 25).map((item, indice) => (
              <li key={item.cod_municipio_ibge}>
                <span className={classe("emendas-ranking__posicao")}>{indice + 1}</span>
                <span className={classe("emendas-ranking__nome")}>{item.municipio_proponente}</span>
                <span
                  className={classe("emendas-ranking__trilho")}
                  aria-hidden
                  style={{
                    ["--fatia" as string]: `${
                      maiorValorMunicipio
                        ? (100 * Number(item.valor_emendas)) / Number(maiorValorMunicipio)
                        : 0
                    }%`,
                  }}
                />
                <span className={classe("emendas-ranking__valor")}>
                  {moeda(item.valor_emendas)}
                  <small>{NUMERO.format(item.quantidade_emendas)} emendas</small>
                </span>
              </li>
            ))}
          </ol>
        </section>
    </>
  );
}

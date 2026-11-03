/** Tabela das emendas por parlamentar, na janela de emendas. */
import { RoscaComposicao } from "../RoscaComposicao";
import { SEM_LEGENDA, rotularPartido } from "../../../hooks/useEmendas";
import { NUMERO, classe, moeda } from "../comumDaJanela.ts";
import type { VisaoDaJanela } from "../EmendasWindow.tsx";

export function EmendasPorParlamentar({ visao }: { visao: VisaoDaJanela }) {
  const { municipioNome, recorteMunicipal, parlamentares } = visao;
  return (
    <>
        <section className={classe("emendas-secao")}>
          <h3>
            Parlamentares{" "}
            {recorteMunicipal && municipioNome ? `· ${municipioNome}` : "· estado"}
          </h3>
          <RoscaComposicao
            maximoNaLegenda={9}
            fatias={[
              ...parlamentares.slice(0, 8).map((item) => ({
                chave: item.nome_parlamentar ?? "sem-nome",
                rotulo: item.nome_parlamentar ?? "Não informado",
                valor: Number(item.valor_emendas),
              })),
              ...(parlamentares.length > 8
                ? [
                    {
                      chave: "demais-parlamentares",
                      rotulo: `Demais ${parlamentares.length - 8}`,
                      valor: parlamentares
                        .slice(8)
                        .reduce((soma, item) => soma + Number(item.valor_emendas), 0),
                      neutra: true,
                    },
                  ]
                : []),
            ]}
          />
          <table className={classe("emendas-tabela")}>
            <thead>
              <tr>
                <th scope="col">Parlamentar</th>
                <th scope="col">Partido</th>
                <th scope="col">Emendas</th>
                <th scope="col">Valor</th>
              </tr>
            </thead>
            <tbody>
              {parlamentares.map((item) => (
                <tr key={`${item.nome_parlamentar}-${item.tipo_parlamentar}`}>
                  <td>{item.nome_parlamentar ?? "Não informado"}</td>
                  <td className={classe(SEM_LEGENDA.has(item.partido) ? "is-sem-legenda" : "")}>
                    {rotularPartido(item.partido)}
                    {item.origem_do_partido === "automatico" && (
                      <small title="Atribuição automática, ainda sem revisão"> · não revisado</small>
                    )}
                  </td>
                  <td>{NUMERO.format(item.quantidade_emendas)}</td>
                  <td>{moeda(item.valor_emendas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
    </>
  );
}

/**
 * Totais das emendas na janela, com o aviso de cobertura partidária. O aviso é parte
 * do dado: enquanto a revisão do mapeamento parlamentar→partido não avança, a fatia
 * sem legenda domina o gráfico, e escondê-la sugeriria que os partidos listados
 * explicam o estado inteiro.
 */
import { NUMERO, classe, moeda, porcentagem } from "../comumDaJanela.ts";
import type { VisaoDaJanela } from "../EmendasWindow.tsx";

export function TotaisDasEmendas({ visao }: { visao: VisaoDaJanela }) {
  const { resumo } = visao;
  return (
    <>
        {resumo && (
          <>
            <section className={classe("emendas-totais")}>
              <article>
                <span>Total destinado ao estado</span>
                <strong>{moeda(resumo.valor_total)}</strong>
                <small>
                  {NUMERO.format(resumo.quantidade_emendas)} emendas ·{" "}
                  {NUMERO.format(resumo.municipios_alcancados)} municípios
                </small>
              </article>
              <article>
                <span>Com partido identificado</span>
                <strong>{moeda(resumo.valor_com_partido)}</strong>
                <small>{porcentagem(resumo.valor_com_partido, resumo.valor_total)} do total</small>
              </article>
              <article>
                <span>Sem partido atribuível</span>
                <strong>{moeda(resumo.valor_sem_partido_atribuivel)}</strong>
                <small>bancada, comissão e relator geral</small>
              </article>
            </section>

            <p className={classe("emendas-cobertura")}>
              {resumo.valor_nao_identificado > 0 && (
                <>
                  {moeda(resumo.valor_nao_identificado)} (
                  {porcentagem(resumo.valor_nao_identificado, resumo.valor_total)}) são de
                  emendas individuais ainda sem correspondência confirmada no cadastro do
                  TSE.{" "}
                </>
              )}
              {resumo.valor_atribuido_sem_revisao > 0 && (
                <>
                  {moeda(resumo.valor_atribuido_sem_revisao)} foram atribuídos
                  automaticamente e aguardam revisão.
                </>
              )}
            </p>
          </>
        )}
    </>
  );
}

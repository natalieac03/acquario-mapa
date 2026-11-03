/** Vista de metodologia da janela Oportunidades. */
import { TriangleAlert } from "lucide-react";
import { ESTADO } from "../../../config/estado.ts";
import { LIMIARES } from "../../../utils/opportunityTypes.ts";
import { contarTiposDisponiveis } from "../../../utils/opportunityInputs.ts";
import { SEM_DADO, classe, numero } from "../comum.ts";
import type { VisaoDoCorpo } from "../CorpoDasOportunidades.tsx";

export function Metodologia({ visao }: { visao: VisaoDoCorpo }) {
  const { atual, selecao, insumos, diagnostico } = visao;
  return (
    <>
            <section className={classe("opportunities-metodo")}>
              <h3 className={classe("opportunities-titulo")}>Limiares e fontes</h3>
              <p>
                Pleito de referência: {atual.electionYear}, {atual.officeName},
                turno {atual.round}. Taxa de referência estadual:{" "}
                {atual.taxaReferencia !== null
                  ? `${numero(atual.taxaReferencia * 100, 2)}%`
                  : SEM_DADO}
                . Suavização: prior {atual.prior.origin}, força{" "}
                {numero(atual.prior.strength, 0)}
                {atual.prior.capped ? " (limitada pelo teto)" : ""}.
              </p>
              <p>
                Pleito de comparação:{" "}
                {selecao.anterior
                  ? `${selecao.anterior.electionYear}, ${selecao.anterior.officeName}`
                  : "nenhum"}
                . Entraram na conta apenas pleitos com votação em ao menos{" "}
                {selecao.minimoDeMunicipios} dos {ESTADO.municipios}{" "}
                municípios
                {selecao.descartados.length > 0
                  ? `; ficaram de fora ${selecao.descartados
                      .map(
                        (pleito) =>
                          `${pleito.officeName} ${pleito.electionYear} (${pleito.municipiosComVoto})`,
                      )
                      .join(", ")}`
                  : ""}
                .{" "}
                {contarTiposDisponiveis(insumos)} dos 7 tipos têm insumo
                neste snapshot; os demais aparecem no painel com o motivo.
              </p>
              {selecao.avisoDeComparacao && (
                <p className={classe("opportunities-metodo__ressalva")}>
                  <TriangleAlert size={14} aria-hidden />
                  {selecao.avisoDeComparacao}
                </p>
              )}
              <p>
                Limiares em uso, e quantos territórios cada um deixa
                passar neste snapshot. O limiar sozinho parece critério;
                só com a contagem ao lado dá para ver se ele está
                separando alguma coisa. São escolhas de configuração, não
                resultados de estimação.
              </p>
              <ul className={classe("opportunities-limiares")}>
                {diagnostico.map((item) => (
                  <li
                    key={item.rotulo}
                    className={classe(
                      item.poucoSeletivo ? "is-pouco-seletivo" : undefined
                    )}
                  >
                    <strong>{item.rotulo}</strong>
                    <span>{item.corte}</span>
                    <span>
                      {item.passam} de {item.total}
                    </span>
                    {item.poucoSeletivo && (
                      <small>
                        não separa: quase todo território cai do mesmo
                        lado deste corte
                      </small>
                    )}
                  </li>
                ))}
              </ul>
              <p>
                Queda relevante ≥ {LIMIARES.quedaRelevante * 100}%,
                estabilidade ≤ {LIMIARES.estabilidade * 100}%.
              </p>
              <p>
                Fontes: TSE (votação por município, perfil do eleitorado) e
                IBGE (Censo 2022, indicadores municipais). A similaridade
                mede semelhança entre características territoriais
                agregadas; não descreve pessoas nem prevê comportamento
                eleitoral. Raça, deficiência e nome social existem no dado
                do TSE e foram deliberadamente deixados fora do cálculo.
              </p>
              <p>
                A comparação é entre MUNICÍPIOS: os indicadores do IBGE
                existem nessa escala, e comparar município com seção seria
                juntar universos diferentes.
              </p>
            </section>
    </>
  );
}

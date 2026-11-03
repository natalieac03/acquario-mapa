/** Conteúdo da janela Oportunidades para o tipo escolhido no rail. */
import { TIPOS } from "../../../utils/opportunityTypes.ts";
import { classe } from "../comum.ts";
import { ListaDoTipo } from "./ListaDoTipo.tsx";
import type { VisaoDoCorpo } from "../CorpoDasOportunidades.tsx";

export function DetalheDoTipo({ visao }: { visao: VisaoDoCorpo }) {
  const { atual, ancoras, tipoAtivo, detalhe } = visao;
  return (
    <>
            <section>
              <h3 className={classe("opportunities-titulo")}>
                {tipoAtivo ? TIPOS[tipoAtivo].label : ""}
              </h3>
              <p className={classe("stats-lede")}>
                {tipoAtivo ? TIPOS[tipoAtivo].pergunta : ""}{" "}
                <strong>{detalhe.length}</strong> de{" "}
                {atual.territorios.length} territórios analisados, a partir
                de {ancoras.length} bases de referência ({atual.electionYear},{" "}
                {atual.officeName}). A similaridade mede semelhança entre
                características territoriais agregadas — não é previsão de
                comportamento de eleitores.
              </p>

              <ListaDoTipo visao={visao} />
            </section>
    </>
  );
}

/** Composição por partido do estado, na aba de emendas. */
import { RoscaPartidos } from "./comum.tsx";
import type { VisaoDaAba } from "../../EmendasTab.tsx";

export function PartidosDoRecorte({ visao }: { visao: VisaoDaAba }) {
  const { controller, partidos, carregando, erro } = visao;
  return (
    <>
        {!erro && !carregando && partidos.length > 0 && (
          <section className="emendas-aba__secao">
            <h4>Composição por partido · estado</h4>
            <RoscaPartidos
              fatias={partidos}
              total={partidos.reduce(
                (soma, item) => soma + Number(item.valor_emendas),
                0,
              )}
              aoSelecionar={controller.setPartido}
            />
          </section>
        )}
    </>
  );
}

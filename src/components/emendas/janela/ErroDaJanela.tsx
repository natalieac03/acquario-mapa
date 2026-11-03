/** Mensagem de erro da janela de emendas. */
import { classe } from "../comumDaJanela.ts";
import type { VisaoDaJanela } from "../EmendasWindow.tsx";

export function ErroDaJanela({ visao }: { visao: VisaoDaJanela }) {
  const { erro } = visao;
  return (
    <>
        {erro && (
          <p className={classe("stats-window__erro")} role="alert">
            {erro}
          </p>
        )}
    </>
  );
}

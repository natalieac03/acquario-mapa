/** Cabeçalho da aba de emendas, com o indicador de carregamento. */
import { Landmark, LoaderCircle } from "lucide-react";
import type { VisaoDaAba } from "../../EmendasTab.tsx";

export function CabecalhoDaAba({ visao }: { visao: VisaoDaAba }) {
  const { carregando } = visao;
  return (
    <>
        <header className="emendas-aba__cabecalho">
          <Landmark size={16} aria-hidden />
          <div>
            <strong>Emendas no mapa</strong>
            <span>federais · município do proponente</span>
          </div>
          {carregando && <LoaderCircle size={14} className="spin" aria-label="Carregando" />}
        </header>
    </>
  );
}

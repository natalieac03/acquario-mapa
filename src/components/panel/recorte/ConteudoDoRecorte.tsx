/** Conteúdo do painel do recorte: estado vazio com atalho para selecionar no mapa, ou resumo e lista. */
import { MousePointer2, ScanLine } from "lucide-react";
import { ResumoDoRecorte } from "./ResumoDoRecorte.tsx";
import { ListaDoRecorte } from "./ListaDoRecorte.tsx";
import type { VisaoDoRecorte } from "../SelectionPanel.tsx";

export function ConteudoDoRecorte({ visao }: { visao: VisaoDoRecorte }) {
  const { onSetMapMode, municipalities } = visao;
  return (
    <>
        {municipalities.length === 0 ? (
          <div className="workspace-empty-state selection-empty-state">
            <ScanLine size={29} />
            <strong>Seu recorte está vazio</strong>
            <span>
              Ative a seleção pelo mapa ou abra um município e use “Adicionar”.
            </span>
            <button type="button" onClick={() => onSetMapMode(true)}>
              <MousePointer2 size={15} />
              Selecionar no mapa
            </button>
          </div>
        ) : (
          <>
            <ResumoDoRecorte visao={visao} />

            <ListaDoRecorte visao={visao} />
          </>
        )}
    </>
  );
}

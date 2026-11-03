/**
 * Trajetória ainda não gerada: o painel explica como gerar em vez de mostrar zeros.
 */
import { TrendingUp } from "lucide-react";
import { CANDIDATA } from "../../../config/campanha.ts";

export function TrajetoriaPendente() {
  return (
  <div
    className="sidebar-view candidate-view"
    role="tabpanel"
    id="sidebar-candidate-panel"
  >
    <div className="workspace-view-header">
      <div>
        <span className="panel-eyebrow">Trajetória nominal</span>
        <h2>{CANDIDATA.nomeCompleto}</h2>
      </div>
    </div>
    <div className="workspace-empty-state candidate-empty-state">
      <TrendingUp size={26} />
      <strong>Trajetória ainda não gerada</strong>
      <span>
        Este painel lê o voto nominal da candidata, eleição por eleição,
        direto dos dados abertos do TSE. Rode <code>bash gerar_dados.sh</code>{" "}
        na raiz do projeto para baixar e processar os arquivos.
      </span>
    </div>
  </div>
  );
}

/** Estado vazio do histórico quando o snapshot do TSE ainda não foi gerado na instalação. */
import { ESTADO } from "../../../config/estado.ts";
import { Vote } from "lucide-react";

export function HistoricoPendente() {
  return (
  <div
    className="sidebar-view election-view"
    role="tabpanel"
    id="sidebar-elections-panel"
  >
    <div className="workspace-view-header">
      <div>
        <span className="panel-eyebrow">Resultados oficiais agregados</span>
        <h2>Histórico de votação</h2>
      </div>
    </div>
    <div className="workspace-empty-state">
      <Vote size={26} aria-hidden />
      <strong>Histórico ainda não gerado</strong>
      <span>
        Esta camada lê os resultados de Presidente e Governador {ESTADO.de},
        município por município, direto dos dados abertos do TSE — que ainda
        não foram baixados nesta instalação. Rode{" "}
        <code>bash gerar_dados.sh</code> na raiz do projeto e volte aqui.
      </span>
    </div>
  </div>
  );
}

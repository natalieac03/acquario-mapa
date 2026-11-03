/** Título do painel do espectro, botão de restaurar o padrão e a explicação de como o índice é calculado. */
import { RotateCcw } from "lucide-react";
import type { VisaoDoEspectro } from "./visao.ts";

export function CabecalhoDoEspectro({ visao }: { visao: VisaoDoEspectro }) {
  const { onReset } = visao;
  return (
    <>
        <div className="workspace-view-header">
          <div>
            <span className="panel-eyebrow">Descrição de resultado apurado</span>
            <h2>Espectro ideológico</h2>
          </div>
          <button
            className="workspace-clear-button analysis-reset-button"
            type="button"
            onClick={onReset}
            aria-label="Restaurar espectro padrão"
            title="Restaurar espectro padrão"
          >
            <RotateCcw size={16} />
          </button>
        </div>

        <p className="workspace-description">
          Cada partido votado recebe uma nota de 0 (extrema esquerda) a 10
          (extrema direita) atribuída por especialistas. O índice do município é a
          média dessas notas, ponderada pelos votos que cada partido recebeu ali.
        </p>
    </>
  );
}

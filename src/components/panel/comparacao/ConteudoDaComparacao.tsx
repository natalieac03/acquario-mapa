/**
 * Conteúdo da aba Comparar: estado vazio ou a seleção e o quadro comparativo.
 */
import { ArrowLeft, GitCompareArrows } from "lucide-react";
import { SelecaoComparada } from "./SelecaoComparada.tsx";
import { QuadroComparativo } from "./QuadroComparativo.tsx";
import type { VisaoDaComparacao } from "../ComparisonPanel.tsx";

export function ConteudoDaComparacao({ visao }: { visao: VisaoDaComparacao }) {
  const { municipalities, onBackToOverview } = visao;
  return (
    <>
        {municipalities.length === 0 ? (
          <div className="workspace-empty-state">
            <GitCompareArrows size={28} />
            <strong>Nenhum município adicionado</strong>
            <span>
              Abra um município no mapa e use o botão “Comparar” no resumo. Com
              esta aba aberta, você também pode clicar nos municípios direto no
              mapa (ou buscá-los) para adicioná-los.
            </span>
            <button type="button" onClick={onBackToOverview}>
              <ArrowLeft size={15} />
              Voltar ao resumo
            </button>
          </div>
        ) : (
          <>
            <SelecaoComparada visao={visao} />

            <QuadroComparativo visao={visao} />
          </>
        )}
    </>
  );
}

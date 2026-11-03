/**
 * Aba Análise: indicador socioeconômico escolhido, faixas em foco, ranking e exportação.
 *
 * - mapShapes são as geometrias do map.data, null enquanto o mapa não carregou
 *   (sem elas não há PNG nem figura no relatório).
 * - O relatório reaproveita o desenho do PNG do mapa como figura; só o PDF embute
 *   imagem, a planilha é para trabalhar os números.
 */
import { INITIAL_RANKING_SIZE } from "./analise/comum.ts";
import { useState } from "react";
import type {
  AnalysisBand,
  AnalysisMetricId,
  AnalysisModel,
  AnalysisSortDirection,
  AnalysisState,
} from "../../types/analysis";
import { ALL_ANALYSIS_BANDS, createAnalysisCsv, getAnalysisCsvFilename } from "../../utils/analysis/index.ts";
import { formatInteger } from "../../utils/electorate";
import { downloadTextFile } from "../../utils/browser";
import {
  buildAnalysisMapExport,
  exportMapAsPng,
  renderMapExportCanvas,
  type MapExportShape,
} from "../../utils/mapExport/index.ts";
import { canvasToReportImage } from "../../utils/chartImage";
import { useReportExport, type ReportFormat } from "../../hooks/useReportExport";
import { buildAnalysisReport } from "../../utils/reportLayers/index.ts";
import { ExportActions } from "./ExportActions";
import { CabecalhoDaAnalise } from "./analise/CabecalhoDaAnalise.tsx";
import { MetricaDaAnalise } from "./analise/MetricaDaAnalise.tsx";
import { FonteDaAnalise } from "./analise/FonteDaAnalise.tsx";
import { ResumoDaAnalise } from "./analise/ResumoDaAnalise.tsx";
import { FaixasDaAnalise } from "./analise/FaixasDaAnalise.tsx";
import { RankingDaAnalise } from "./analise/RankingDaAnalise.tsx";
import { NotaDaAnalise } from "./analise/NotaDaAnalise.tsx";

type AnalysisPanelProps = {
  model: AnalysisModel;
  state: AnalysisState;
  mapShapes: MapExportShape[] | null;
  municipalityCount: number;
  onMetricChange: (metricId: AnalysisMetricId) => void;
  onToggleBand: (band: AnalysisBand) => void;
  onShowAllBands: () => void;
  onSortChange: (direction: AnalysisSortDirection) => void;
  onReset: () => void;
  onSelect: (id: string) => void;
};


function useVisao({
  model,
  state,
  mapShapes,
  municipalityCount,
  onMetricChange,
  onToggleBand,
  onShowAllBands,
  onSortChange,
  onReset,
  onSelect,
}: AnalysisPanelProps) {
  const [showAllRanking, setShowAllRanking] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const allBandsActive = state.activeBands.length === ALL_ANALYSIS_BANDS.length;
  const visibleRanking = showAllRanking
    ? model.filteredItems
    : model.filteredItems.slice(0, INITIAL_RANKING_SIZE);
  const range = model.focusedMaximum - model.focusedMinimum;

  const handleExport = () => {
    if (model.filteredItems.length === 0) return;

    downloadTextFile(
      createAnalysisCsv(model),
      getAnalysisCsvFilename(state.metricId),
      "text/csv;charset=utf-8",
    );
    setExportMessage(
      `${formatInteger(model.filteredItems.length)} municípios exportados.`,
    );
  };

  const canExportImage = mapShapes !== null && mapShapes.length > 0;
  const handleImageExport = () => {
    if (!mapShapes || mapShapes.length === 0) return;
    void exportMapAsPng(mapShapes, buildAnalysisMapExport(model)).then(
      (exported) =>
        setExportMessage(
          exported
            ? "Imagem do mapa exportada em PNG."
            : "Não foi possível gerar a imagem do mapa.",
        ),
    );
  };

  const imagensDoMapa = (formato: ReportFormat) => {
    if (formato !== "pdf" || !mapShapes || mapShapes.length === 0) return [];
    const exportData = buildAnalysisMapExport(model);
    const canvas = renderMapExportCanvas(mapShapes, exportData);
    const imagem = canvas
      ? canvasToReportImage(canvas, {
          title: "Mapa do recorte",
          caption: `${exportData.title} · ${exportData.subtitle}`,
        })
      : null;
    return imagem ? [imagem] : [];
  };

  const { exportando, exportar } = useReportExport(
    (formato) =>
      buildAnalysisReport({
        model,
        municipalityCount,
        generatedAt: new Date(),
        images: imagensDoMapa(formato),
      }),
    setExportMessage,
  );

  return { model, state, mapShapes, municipalityCount, onMetricChange, onToggleBand, onShowAllBands, onSortChange, onReset, onSelect, showAllRanking, setShowAllRanking, exportMessage, setExportMessage, allBandsActive, visibleRanking, range, handleExport, canExportImage, handleImageExport, imagensDoMapa, exportando, exportar };
}

export type VisaoDaAnalise = ReturnType<typeof useVisao>;

export function AnalysisPanel(props: AnalysisPanelProps) {
  const visao = useVisao(props);
  const { model, exportMessage, handleExport, canExportImage, handleImageExport, exportando, exportar } = visao;

  return (
    <div className="sidebar-view" role="tabpanel" id="sidebar-analysis-panel">
      <CabecalhoDaAnalise visao={visao} />

      <MetricaDaAnalise visao={visao} />

      <FonteDaAnalise visao={visao} />

      <ResumoDaAnalise visao={visao} />

      <FaixasDaAnalise visao={visao} />

      <RankingDaAnalise visao={visao} />

      <ExportActions
        exportando={exportando}
        onExport={exportar}
        onCsv={handleExport}
        onImage={handleImageExport}
        csvLabel="Arquivo .csv com todas as colunas técnicas do recorte, para cruzar em outra ferramenta"
        csvDisabled={model.filteredItems.length === 0}
        imageDisabled={!canExportImage}
        imageTitle={
          canExportImage
            ? "Gera um PNG do mapa coroplético atual, com legenda e fonte"
            : "O mapa ainda não carregou: a imagem é desenhada a partir das geometrias da malha exibida"
        }
      />
      <div className="sr-only" role="status" aria-live="polite">
        {exportMessage}
      </div>

      <NotaDaAnalise />
    </div>
  );
}

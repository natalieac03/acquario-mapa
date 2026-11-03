/**
 * Aba Eleições: histórico municipal do TSE por pleito, candidatura, métrica e faixas.
 *
 * - model é null enquanto o snapshot do TSE for placeholder ("pendente"): o painel
 *   declara a ausência e diz o que rodar (HistoricoPendente), sem inventar pleito,
 *   candidato ou percentual.
 * - Esse desvio fica em ElectionHistoryPanel, ANTES de qualquer hook: todos os hooks
 *   (estado, memos, useReportExport) vivem em useVisao, chamado só por HistoricoCompleto,
 *   então a ordem dos hooks nunca varia entre renderizações.
 * - mapShapes são as geometrias do map.data, null enquanto o mapa não carregou.
 * - O relatório do recorte é montado por useReportExport; só o PDF embute a imagem
 *   do mapa.
 */
import { INITIAL_RANKING_SIZE } from "./historico/comum.ts";
import { useMemo, useState } from "react";
import type { AnalysisBand, AnalysisSortDirection } from "../../types/analysis";
import type {
  ElectionDataset,
  ElectionMetricId,
  ElectionModel,
  ElectionState,
} from "../../types/elections";
import { ALL_ANALYSIS_BANDS } from "../../utils/analysis/index.ts";
import { downloadTextFile } from "../../utils/browser";
import {
  buildElectionMapExport,
  exportMapAsPng,
  renderMapExportCanvas,
  type MapExportShape,
} from "../../utils/mapExport/index.ts";
import { canvasToReportImage } from "../../utils/chartImage";
import { useReportExport } from "../../hooks/useReportExport";
import { buildElectionReport } from "../../utils/reportLayers/index.ts";
import { ExportActions } from "./ExportActions";
import { createElectionCsv, getComparableContests, getElectionCsvFilename } from "../../utils/elections/index.ts";
import { formatInteger } from "../../utils/electorate";
import { HistoricoPendente } from "./historico/HistoricoPendente.tsx";
import { CabecalhoDoHistorico } from "./historico/CabecalhoDoHistorico.tsx";
import { FiltrosDoPleito } from "./historico/FiltrosDoPleito.tsx";
import { CandidaturaEmFoco } from "./historico/CandidaturaEmFoco.tsx";
import { MetricaDoHistorico } from "./historico/MetricaDoHistorico.tsx";
import { FonteDoHistorico } from "./historico/FonteDoHistorico.tsx";
import { ResumoDoHistorico } from "./historico/ResumoDoHistorico.tsx";
import { FaixasDoHistorico } from "./historico/FaixasDoHistorico.tsx";
import { ClassificacaoDoPleito } from "./historico/ClassificacaoDoPleito.tsx";
import { RankingDoHistorico } from "./historico/RankingDoHistorico.tsx";
import { NotaDoHistorico } from "./historico/NotaDoHistorico.tsx";

export type ElectionHistoryPanelProps = {
  dataset: ElectionDataset;
  model: ElectionModel | null;
  state: ElectionState;
  mapShapes: MapExportShape[] | null;
  selectedMunicipalityId: string | null;
  onContestChange: (contestId: string) => void;
  onCandidateChange: (candidateId: string) => void;
  onMetricChange: (metricId: ElectionMetricId) => void;
  onComparisonContestChange: (contestId: string) => void;
  onComparisonCandidateChange: (candidateId: string) => void;
  onToggleBand: (band: AnalysisBand) => void;
  onShowAllBands: () => void;
  onSortChange: (direction: AnalysisSortDirection) => void;
  onReset: () => void;
  onSelect: (id: string) => void;
};




export function ElectionHistoryPanel(props: ElectionHistoryPanelProps) {
  if (props.model === null) return <HistoricoPendente />;
  return <HistoricoCompleto {...props} model={props.model} />;
}

type PropsDoHistorico = ElectionHistoryPanelProps & { model: ElectionModel };

function useVisao({
  dataset,
  model,
  state,
  mapShapes,
  selectedMunicipalityId,
  onContestChange,
  onCandidateChange,
  onMetricChange,
  onComparisonContestChange,
  onComparisonCandidateChange,
  onToggleBand,
  onShowAllBands,
  onSortChange,
  onReset,
  onSelect,
}: PropsDoHistorico) {
  const [showAllRanking, setShowAllRanking] = useState(false);
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const years = useMemo(
    () => Array.from(new Set(dataset.contests.map((item) => item.electionYear))).sort((a, b) => b - a),
    [dataset.contests],
  );
  const offices = useMemo(
    () => Array.from(new Set(dataset.contests.map((item) => item.officeName))),
    [dataset.contests],
  );
  const { exportando, exportar } = useReportExport(
    (formato) => {
      if (model === null) return null;
      const exportData = buildElectionMapExport(model);
      const canvas =
        formato === "pdf" && mapShapes && mapShapes.length > 0
          ? renderMapExportCanvas(mapShapes, exportData)
          : null;
      const imagem = canvas
        ? canvasToReportImage(canvas, {
            title: "Mapa do recorte",
            caption: `${exportData.title} · ${exportData.subtitle}`,
          })
        : null;
      return buildElectionReport({
        model,
        generatedAt: new Date(),
        images: imagem ? [imagem] : [],
      });
    },
    setExportMessage,
  );


  const comparableContests = getComparableContests(dataset, model.contest);
  const comparisonMissing =
    state.metricId === "swing" && !model.comparisonCandidate;
  const selectedItem = selectedMunicipalityId
    ? model.allItems.find(
        (item) => item.municipality.ibgeCode === selectedMunicipalityId,
      )
    : undefined;
  const visibleRanking = showAllRanking
    ? model.filteredItems
    : model.filteredItems.slice(0, INITIAL_RANKING_SIZE);
  const visibleCandidates = showAllCandidates
    ? model.contest.candidates
    : model.contest.candidates.slice(0, 5);
  const allBandsActive = state.activeBands.length === ALL_ANALYSIS_BANDS.length;
  const range = model.focusedMaximum - model.focusedMinimum;

  const findContest = (year: number, officeName: string, round: number) =>
    dataset.contests.find(
      (contest) =>
        contest.electionYear === year &&
        contest.officeName === officeName &&
        contest.round === round,
    ) ??
    dataset.contests.find(
      (contest) =>
        contest.electionYear === year && contest.officeName === officeName,
    ) ??
    dataset.contests.find((contest) => contest.electionYear === year) ??
    model.contest;

  const selectContest = (year: number, officeName: string, round: number) => {
    onContestChange(findContest(year, officeName, round).id);
    setShowAllRanking(false);
    setShowAllCandidates(false);
  };

  const handleExport = () => {
    downloadTextFile(
      createElectionCsv(model),
      getElectionCsvFilename(model),
      "text/csv;charset=utf-8",
    );
    setExportMessage(`${formatInteger(model.filteredItems.length)} municípios exportados.`);
  };

  const canExportImage = mapShapes !== null && mapShapes.length > 0;
  const handleImageExport = () => {
    if (!mapShapes || mapShapes.length === 0) return;
    void exportMapAsPng(mapShapes, buildElectionMapExport(model)).then(
      (exported) =>
        setExportMessage(
          exported
            ? "Imagem do mapa exportada em PNG."
            : "Não foi possível gerar a imagem do mapa.",
        ),
    );
  };

  return { dataset, model, state, mapShapes, selectedMunicipalityId, onContestChange, onCandidateChange, onMetricChange, onComparisonContestChange, onComparisonCandidateChange, onToggleBand, onShowAllBands, onSortChange, onReset, onSelect, showAllRanking, setShowAllRanking, showAllCandidates, setShowAllCandidates, exportMessage, setExportMessage, years, offices, exportando, exportar, comparableContests, comparisonMissing, selectedItem, visibleRanking, visibleCandidates, allBandsActive, range, findContest, selectContest, handleExport, canExportImage, handleImageExport };
}

export type VisaoDoHistorico = ReturnType<typeof useVisao>;

export function HistoricoCompleto(props: PropsDoHistorico) {
  const visao = useVisao(props);
  const { model, exportMessage, exportando, exportar, handleExport, canExportImage, handleImageExport } = visao;

  return (
    <div className="sidebar-view election-view" role="tabpanel" id="sidebar-elections-panel">
      <CabecalhoDoHistorico visao={visao} />

      <FiltrosDoPleito visao={visao} />

      <CandidaturaEmFoco visao={visao} />

      <MetricaDoHistorico visao={visao} />

      <FonteDoHistorico visao={visao} />

      <ResumoDoHistorico visao={visao} />

      <FaixasDoHistorico visao={visao} />

      <ClassificacaoDoPleito visao={visao} />

      <RankingDoHistorico visao={visao} />

      <ExportActions
        exportando={exportando}
        onExport={exportar}
        onCsv={handleExport}
        onImage={handleImageExport}
        csvLabel="Arquivo .csv com a série municipal completa, para cruzar em outra ferramenta"
        csvDisabled={model.filteredItems.length === 0}
        imageDisabled={!canExportImage}
        imageTitle={
          canExportImage
            ? "Gera um PNG do mapa coroplético atual, com legenda e fonte"
            : "O mapa ainda não carregou: a imagem é desenhada a partir das geometrias da malha exibida"
        }
      />
      <div className="sr-only" role="status" aria-live="polite">{exportMessage}</div>

      <NotaDoHistorico />
    </div>
  );
}

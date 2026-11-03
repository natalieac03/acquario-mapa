/**
 * Aba Locais de votação: medida (índice, voto na sigla ou votos da candidata), pleito,
 * unidade, faixas e ranking dos locais.
 *
 * - Troca de medida: sair da medida da candidata apaga o pleito dela; entrar apaga a
 *   sigla. As três medidas nunca ficam ligadas juntas, e cada saída guarda a escolha
 *   para a volta: a última sigla olhada (sem voto no pleito atual, o modelo cai na
 *   mais votada) e o último pleito DELA (volta o que estava aberto, não o mais recente).
 * - Toda escolha que muda o recorte devolve o ranking aos 10 primeiros.
 * - A medida da candidata não depende do arquivo de votos por sigla.
 * - mapShapes são as geometrias do map.data, null enquanto o mapa não carregou.
 */
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import type { AnalysisBand, AnalysisSortDirection } from "../../types/analysis";
import type {
  PollingDataStatus,
  PollingMetric,
  PollingModel,
  PollingPlacesMetadata,
  PollingState,
  PollingViewMode,
} from "../../types/pollingPlaces";
import type { PartySpectrumRegistry, SpectrumSourceContest } from "../../types/spectrum";
import type { MapExportShape } from "../../utils/mapExport/index.ts";
import { describePollingLayer, describePollingScope, getPollingUnitLabel } from "../../utils/pollingPlaces/index.ts";
import { ExportActions } from "./ExportActions";
import { AvisosDeCarga } from "./locais/AvisosDeCarga.tsx";
import { FaixasEmFoco } from "./locais/FaixasEmFoco.tsx";
import { lerCamada, type LeituraDaCamada } from "./locais/leitura.ts";
import { LimitesDaLeitura, NotaDaMedida } from "./locais/LimitesDaLeitura.tsx";
import { RankingDeLocais } from "./locais/RankingDeLocais.tsx";
import { BlocosDoRecorte, ResumoDoRecorte } from "./locais/ResumoDoRecorte.tsx";
import { SeletorDeMedida } from "./locais/SeletorDeMedida.tsx";
import { SeletorDePleito } from "./locais/SeletorDePleito.tsx";
import { SeletorDeUnidade } from "./locais/SeletorDeUnidade.tsx";
import { useExportacaoDosLocais } from "./locais/useExportacaoDosLocais.ts";

type PollingPlacesPanelProps = {
  contests: SpectrumSourceContest[];
  registry: PartySpectrumRegistry;
  model: PollingModel;
  state: PollingState;
  placesStatus: PollingDataStatus;
  votesStatus: PollingDataStatus;
  placesMetadata: PollingPlacesMetadata | null;
  mapShapes: MapExportShape[] | null;
  selectedMunicipalityId: string | null;
  onContestChange: (contestId: string) => void;
  onViewModeChange: (viewMode: PollingViewMode) => void;
  onPartyChange: (partyCode: string) => void;
  onCandidateContestChange: (contestId: string | null) => void;
  onCandidateRateChange: (rate: boolean) => void;
  onMunicipalityChange: (municipalityId: string | null) => void;
  onToggleBand: (band: AnalysisBand) => void;
  onShowAllBands: () => void;
  onSortChange: (direction: AnalysisSortDirection) => void;
  onReset: () => void;
  onSelect: (ibgeCode: string) => void;
};

function useTrocaDeMedida(
  model: PollingModel,
  { onPartyChange, onCandidateContestChange }: Pick<PollingPlacesPanelProps, "onPartyChange" | "onCandidateContestChange">,
) {
  const [lastPartyCode, setLastPartyCode] = useState("");
  const [lastCandidateContestId, setLastCandidateContestId] = useState("");
  const trocarMedida = (metric: PollingMetric) => {
    if (model.candidate) setLastCandidateContestId(model.candidate.contestId);
    if (model.partyCode) setLastPartyCode(model.partyCode);
    if (metric === "votosCandidata") {
      const contestId = lastCandidateContestId || model.candidateOptions[0]?.id || "";
      if (!contestId) return false;
      onPartyChange("");
      onCandidateContestChange(contestId);
      return true;
    }
    onCandidateContestChange(null);
    if (metric === "indice") {
      onPartyChange("");
      return true;
    }
    const code = lastPartyCode || model.partyOptions[0]?.code || "";
    if (!code) return false;
    onPartyChange(code);
    return true;
  };
  return { trocarMedida, setLastPartyCode, setLastCandidateContestId };
}

function Cabecalho({ onReset }: { onReset: () => void }) {
  return (
    <div className="workspace-view-header">
      <div>
        <span className="panel-eyebrow">Descrição de resultado apurado</span>
        <h2>Locais de votação</h2>
      </div>
      <button
        className="workspace-clear-button analysis-reset-button"
        type="button"
        onClick={onReset}
        aria-label="Restaurar camada padrão"
        title="Restaurar camada padrão"
      >
        <RotateCcw size={16} />
      </button>
    </div>
  );
}

function tituloDaImagem(model: PollingModel, leitura: LeituraDaCamada, canExportImage: boolean) {
  if (!canExportImage) return "A imagem depende da malha municipal carregada e dos dados desta camada";
  const medida = leitura.isCandidate
    ? `os votos de ${leitura.candidateName || "a candidata"}`
    : leitura.isPartyShare
      ? `o percentual do ${model.partyCode || "partido"}`
      : "o índice";
  return `Gera um PNG com ${medida} agregado por município a partir dos locais`;
}

export function PollingPlacesPanel(props: PollingPlacesPanelProps) {
  const { model, state, placesStatus, mapShapes } = props;
  const [showAllRanking, setShowAllRanking] = useState(false);
  const leitura = lerCamada(model, state, { placesStatus, votesStatus: props.votesStatus });
  const medida = useTrocaDeMedida(model, props);
  const exportacao = useExportacaoDosLocais(model, mapShapes);
  const canExportImage = leitura.dataReady && mapShapes !== null && mapShapes.length > 0;
  const recortar = <T,>(acao: (valor: T) => void) => (valor: T) => {
    acao(valor);
    setShowAllRanking(false);
  };

  return (
    <div className="sidebar-view" role="tabpanel" id="sidebar-polling-panel">
      <Cabecalho onReset={props.onReset} />
      <p className="workspace-description">{describePollingLayer(model)}</p>
      <AvisosDeCarga leitura={leitura} placesStatus={placesStatus} placesMetadata={props.placesMetadata} />
      <SeletorDePleito
        model={model}
        state={state}
        contests={props.contests}
        leitura={leitura}
        onContestChange={recortar(props.onContestChange)}
        onCandidateContest={recortar((contestId: string) => {
          medida.setLastCandidateContestId(contestId);
          props.onCandidateContestChange(contestId);
        })}
      />
      <SeletorDeMedida
        model={model}
        leitura={leitura}
        onMetric={(metric) => {
          if (metric === model.metric) return;
          if (medida.trocarMedida(metric)) setShowAllRanking(false);
        }}
        onParty={recortar((code: string) => {
          medida.setLastPartyCode(code);
          props.onPartyChange(code);
        })}
        onRate={recortar(props.onCandidateRateChange)}
      />
      <SeletorDeUnidade
        model={model}
        state={state}
        leitura={leitura}
        selectedMunicipalityId={props.selectedMunicipalityId}
        onViewMode={recortar(props.onViewModeChange)}
        onMunicipality={recortar(props.onMunicipalityChange)}
      />
      <ResumoDoRecorte model={model} leitura={leitura} />

      {(leitura.dataReady || (leitura.isCandidate && placesStatus === "ready")) && (
        <p className="analysis-note">{describePollingScope(model)}</p>
      )}
      <BlocosDoRecorte model={model} leitura={leitura} registry={props.registry} />
      <FaixasEmFoco
        model={model}
        state={state}
        leitura={leitura}
        onToggleBand={props.onToggleBand}
        onShowAllBands={props.onShowAllBands}
      />
      <RankingDeLocais
        model={model}
        state={state}
        leitura={leitura}
        verTodos={showAllRanking}
        onVerTodos={() => setShowAllRanking((current) => !current)}
        onSortChange={props.onSortChange}
        onShowAllBands={props.onShowAllBands}
        onSelect={props.onSelect}
      />

      <ExportActions
        exportando={exportacao.exportando}
        onExport={exportacao.exportar}
        onCsv={exportacao.exportarCsv}
        onImage={exportacao.exportarImagem}
        csvLabel={`Arquivo .csv com todas as colunas de ${getPollingUnitLabel(model.viewMode)}, para cruzar em outra ferramenta`}
        csvDisabled={model.filteredUnits.length === 0}
        imageDisabled={!canExportImage}
        imageTitle={tituloDaImagem(model, leitura, canExportImage)}
      />
      <div className="sr-only" role="status" aria-live="polite">
        {exportacao.exportMessage}
      </div>

      <LimitesDaLeitura model={model} leitura={leitura} />
      <NotaDaMedida model={model} leitura={leitura} />
    </div>
  );
}

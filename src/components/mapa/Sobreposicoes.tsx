/**
 * Sobreposições do mapa: destaque de hover/seleção, tooltip do município, card
 * "Camada ativa" com seletor rápido de indicador e a legenda da camada.
 *
 * - O destaque pinta só a feature afetada (overrideStyle) e desfaz no cleanup
 *   (revertStyle): duas features por transição, não 246. Só ele assina o hover,
 *   então mover o mouse não re-renderiza mapa nem painel. `mapShapes` nas
 *   dependências é o sinal de "malha carregada" para seleção restaurada por link.
 * - Só a Análise tem seletor rápido (catálogo fechado de indicadores); as outras
 *   camadas dependem de pleito, candidatura ou recorte e abrem o painel. O menu
 *   fecha ao escolher, porque a resposta é o mapa repintado.
 * - O card é indicador de estado, sem fonte/ano/contagens (ficam no painel).
 * - Sem modelo (histórico pendente) a legenda não aparece; legenda null de uma
 *   camada cai na da Análise.
 */
import { useMap } from "@vis.gl/react-google-maps";
import { ChevronDown, Database } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { ANALYSIS_METRICS } from "../../utils/analysis/index.ts";
import { buildMunicipalityStyle, type MunicipalityStyleFlags, type MunicipalityStyleInputs } from "../../utils/mapStyle";
import { CandidateLegend } from "../CandidateLegend";
import { DesastresLegend } from "../desastres/DesastresLegend";
import { EmendasLegend } from "../EmendasTab";
import { ElectionLegend } from "../ElectionLegend";
import { ElectorateLegend } from "../ElectorateLegend";
import { PollingLegend } from "../PollingLegend";
import { RegistrationLegend } from "../RegistrationLegend";
import { SpectrumLegend } from "../SpectrumLegend";
import {
  useAnalise,
  useCadastros,
  useEleicao,
  useDesastres,
  useEmendas,
  useLocais,
  useSelecao,
  useUi,
} from "./contextos";
import { useStoreDeHover } from "./hoverStore";
import { abaDaCamada, cartaoDaCamada, textoDoTooltip, type Contextos } from "./textosDaCamada.ts";
import type { MapLayerId } from "../../types/workspace";
import type { ItensDoMapa } from "./useEstiloDoMapa";

export function DestaqueDoMapa({
  getMunicipalityStyleInputs,
}: {
  getMunicipalityStyleInputs: (id: string) => MunicipalityStyleInputs;
}) {
  const map = useMap();
  const { selected, hover, featureByCodeRef, malha } = useSelecao();
  const hoveredId = useStoreDeHover(hover)?.id ?? null;
  const selectedId = selected?.id ?? null;
  const mapShapes = malha.mapShapes;

  useEffect(() => {
    if (!map) return;

    const dataLayer = map.data;
    const decorated: google.maps.Data.Feature[] = [];
    const decorate = (id: string, flags: MunicipalityStyleFlags) => {
      const feature = featureByCodeRef.current.get(id);
      if (!feature) return;
      dataLayer.overrideStyle(
        feature,
        buildMunicipalityStyle(getMunicipalityStyleInputs(id), flags),
      );
      decorated.push(feature);
    };

    if (selectedId) {
      decorate(selectedId, {
        isSelected: true,
        isHovered: selectedId === hoveredId,
      });
    }
    if (hoveredId && hoveredId !== selectedId) {
      decorate(hoveredId, { isSelected: false, isHovered: true });
    }

    return () => {
      decorated.forEach((feature) => dataLayer.revertStyle(feature));
    };
  }, [featureByCodeRef, getMunicipalityStyleInputs, hoveredId, map, mapShapes, selectedId]);

  return null;
}

export function TooltipDoMunicipio({ itens }: { itens: ItensDoMapa }) {
  const contextos: Contextos = {
    analise: useAnalise(),
    eleicao: useEleicao(),
    cadastros: useCadastros(),
    locais: useLocais(),
    desastres: useDesastres(),
  };
  const { selected, hover, territorialSelection } = useSelecao();
  const hovered = useStoreDeHover(hover);

  if (territorialSelection.mapMode || !hovered || hovered.id === selected?.id) return null;

  return (
    <div className="municipality-tooltip" aria-live="polite">
      <strong>{hovered.name}</strong>
      <span>
        {textoDoTooltip(contextos.analise.camada, contextos, itens, hovered)}
      </span>
    </div>
  );
}

export function CartaoDaCamada() {
  const {
    camada: activeLayer,
    analysis,
    analysisModel,
    seletorAberto: seletorIndicadorAberto,
    alternarSeletor,
    fecharSeletor,
  } = useAnalise();
  const contextos: Contextos = {
    analise: useAnalise(),
    eleicao: useEleicao(),
    cadastros: useCadastros(),
    locais: useLocais(),
    desastres: useDesastres(),
  };
  const { abrirAba } = useUi();
  const cartao = cartaoDaCamada(activeLayer, contextos);

  return (
    <>
      <button
        className="active-layer active-layer--interactive"
        type="button"
        aria-label={cartao.aria}
        onClick={() => {
          if (activeLayer === "analysis") {
            alternarSeletor();
            return;
          }
          abrirAba(abaDaCamada(activeLayer));
        }}
      >
        <div className="active-layer-icon">
          <Database size={18} />
        </div>
        <div>
          <span>Camada ativa</span>
          <strong>
            {cartao.curto}
          </strong>
        </div>
        {activeLayer === "analysis" && (
          <ChevronDown
            size={15}
            className={
              seletorIndicadorAberto ? "active-layer-chevron is-open" : "active-layer-chevron"
            }
            aria-hidden
          />
        )}
      </button>

      {activeLayer === "analysis" && seletorIndicadorAberto && (
        <div className="active-layer-picker" role="menu" aria-label="Indicador do mapa">
          {ANALYSIS_METRICS.map((metrica) => (
            <button
              key={metrica.id}
              type="button"
              role="menuitemradio"
              aria-checked={metrica.id === analysisModel.metric.id}
              className={metrica.id === analysisModel.metric.id ? "is-active" : ""}
              onClick={() => {
                analysis.setMetricId(metrica.id);
                fecharSeletor();
              }}
            >
              <span>{metrica.shortLabel}</span>
              <small>{metrica.label}</small>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

type Legendas = Contextos & {
  emendasLayer: ReturnType<typeof useEmendas>;
};

const LEGENDA_DA_CAMADA: Partial<Record<MapLayerId, (contextos: Legendas) => ReactNode | null>> = {
  emendas: ({ emendasLayer }) => <EmendasLegend controller={emendasLayer} />,
  desastres: ({ desastres }) => <DesastresLegend controller={desastres} />,
  candidato: ({ eleicao: { candidateLayer, candidateModel } }) =>
    candidateModel ? (
    <CandidateLegend
      model={candidateModel}
      onToggleBand={candidateLayer.toggleBand}
      onShowAllBands={candidateLayer.showAllBands}
    />) : null,
  election: ({ eleicao: { electionHistory, electionModel } }) =>
    electionModel ? (
    <ElectionLegend
      metricId={electionModel.metricId}
      metricLabel={
        electionModel.metricId === "swing" && electionModel.comparisonCandidate
          ? `${electionModel.candidate.ballotName} · ${electionModel.metricShortLabel} vs ${electionModel.comparisonCandidate.ballotName} (${electionModel.comparisonContest.electionYear})`
          : `${electionModel.candidate.ballotName} · ${electionModel.metricShortLabel}`
      }
      thresholds={electionModel.thresholds}
      bandCounts={electionModel.bandCounts}
      activeBands={electionHistory.state.activeBands}
      year={electionModel.contest.electionYear}
      round={electionModel.contest.round}
      onToggleBand={electionHistory.toggleBand}
      onShowAllBands={electionHistory.showAllBands}
    />) : null,
  registration: ({ cadastros: { registrationAnalysis, registrationModel } }) => (
    <RegistrationLegend
      metricId={registrationAnalysis.state.metricId}
      metricLabel={registrationModel.metricShortLabel}
      thresholds={registrationModel.thresholds}
      bandCounts={registrationModel.bandCounts}
      zeroMunicipalityCount={registrationModel.allItems.filter((item) => item.band === null).length}
      activeBands={registrationAnalysis.state.activeBands}
      privacyThreshold={registrationModel.privacyThreshold}
      onToggleBand={registrationAnalysis.toggleBand}
      onShowAllBands={registrationAnalysis.showAllBands}
    />),
  polling: ({ locais: { polling, pollingModel } }) => (
    <PollingLegend
      viewMode={pollingModel.viewMode}
      thresholds={pollingModel.thresholds}
      bandCounts={pollingModel.bandCounts}
      metric={pollingModel.metric}
      partyCode={pollingModel.partyCode}
      candidateName={pollingModel.candidate?.nomeUrna ?? ""}
      candidateRate={pollingModel.candidateRate}
      candidateUnmatchedPlaceCount={pollingModel.candidate?.unmatchedPlaceCount ?? 0}
      candidateUnmatchedVotes={pollingModel.candidate?.unmatchedVotes ?? 0}
      missingValueCount={pollingModel.missingValueCount}
      placesWithoutCoordinateCount={pollingModel.placesWithoutCoordinateCount}
      activeBands={polling.state.activeBands}
      waveYear={pollingModel.waveYear}
      bubbleCount={pollingModel.bubbles.length}
      hiddenBubbleCount={pollingModel.hiddenBubbleCount}
      onToggleBand={polling.toggleBand}
      onShowAllBands={polling.showAllBands}
    />),
  spectrum: ({ analise: { spectrumAnalysis, spectrumModel } }) => (
    <SpectrumLegend
      metricId={spectrumModel.metricId}
      metricLabel={
        spectrumModel.metricId === "shift" && spectrumModel.comparisonContest
          ? `Espectro · Deslocamento ${spectrumModel.comparisonContest.electionYear} → ${spectrumModel.contest.electionYear}`
          : `Espectro · ${spectrumModel.metricShortLabel}`
      }
      thresholds={spectrumModel.thresholds}
      bandCounts={spectrumModel.bandCounts}
      missingMunicipalityCount={spectrumModel.missingMunicipalityCount}
      activeBands={spectrumAnalysis.state.activeBands}
      bandMode={spectrumModel.bandMode}
      waveYear={spectrumModel.wave.year}
      waveRespondents={spectrumModel.wave.respondents}
      onToggleBand={spectrumAnalysis.toggleBand}
      onShowAllBands={spectrumAnalysis.showAllBands}
    />),
};

export function LegendaDoMapa() {
  const contextos: Legendas = {
    analise: useAnalise(),
    eleicao: useEleicao(),
    cadastros: useCadastros(),
    locais: useLocais(),
    desastres: useDesastres(),
    emendasLayer: useEmendas(),
  };
  const camada = contextos.analise.camada;
  const legenda = LEGENDA_DA_CAMADA[camada]?.(contextos) ?? null;
  if (legenda) return legenda;
  const { analysis, analysisModel } = contextos.analise;
  return (
    <ElectorateLegend
      metricId={analysis.state.metricId}
      metricLabel={analysisModel.metric.shortLabel}
      thresholds={analysisModel.thresholds}
      bandCounts={analysisModel.bandCounts}
      source={analysisModel.metric.source}
      referenceYear={analysisModel.metric.referenceYear}
      missingMunicipalityCount={analysisModel.missingMunicipalityCount}
      activeBands={analysis.state.activeBands}
      onToggleBand={analysis.toggleBand}
      onShowAllBands={analysis.showAllBands}
    />
  );
}

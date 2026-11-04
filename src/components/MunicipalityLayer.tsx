/**
 * Camada municipal do mapa. O estado vive nos provedores de `./mapa` (análise,
 * eleição, cadastros, locais, seleção, emendas, pedidos de aba); este componente
 * só compõe a tela. O link compartilhado é lido uma vez, antes de os provedores
 * montarem.
 *
 * Enquadramento da candidata: em pleito municipal a disputa foi em UMA cidade e o
 * resto do estado fica cinza, então o mapa enquadra a cidade. Só reenquadra
 * quando a cidade muda (a ref guarda a última enquadrada), nunca a cada render,
 * para não brigar com quem moveu o mapa. Saindo de um pleito municipal que nós
 * enquadramos, volta ao estado inteiro. Sem malha não há o que enquadrar:
 * `mapShapes` está nas dependências para o efeito reexecutar quando os
 * polígonos chegam.
 */
import { AdvancedMarker, useMap } from "@vis.gl/react-google-maps";
import { AlertTriangle, LoaderCircle, MapPin, MousePointer2, ScanLine, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { CENTRO_DO_ESTADO } from "../config/map";
import { parseSharedWorkspaceUrl } from "../utils/selection";
import { DataAgentChat } from "./DataAgentChat";
import { MunicipalityPanel } from "./MunicipalityPanel";
import { TerritorialSearch } from "./TerritorialSearch";
import {
  useAnalise,
  useCadastros,
  useEleicao,
  useLocais,
  useSelecao,
} from "./mapa/contextos";
import { municipalitySearchOptions, validMunicipalityIds } from "./mapa/dadosTerritoriais";
import { useMisturaDoMapa } from "./mapa/useMisturaDoMapa";
import { clampZoomKeepingFocus, getFeatureBounds, getMapPadding } from "./mapa/geometria";
import { PollingBubbles, RegistrationClusters } from "./mapa/Marcadores";
import { ProvedoresDoMapa } from "./mapa/Provedores";
import {
  CartaoDaCamada,
  DestaqueDoMapa,
  LegendaDoMapa,
  TooltipDoMunicipio,
} from "./mapa/Sobreposicoes";
import { useDadosDoAgente } from "./mapa/useDadosDoAgente";
import { useEntradasDeEstilo, useItensDoMapa } from "./mapa/useEstiloDoMapa";

export function MunicipalityLayer() {
  const compartilhado = useMemo(
    () =>
      typeof window === "undefined"
        ? null
        : parseSharedWorkspaceUrl(window.location.href, validMunicipalityIds),
    [],
  );
  return (
    <ProvedoresDoMapa compartilhado={compartilhado}>
      <ConteudoDoMapa />
    </ProvedoresDoMapa>
  );
}

function useEnquadramentoDaCandidata() {
  const map = useMap();
  const { camada: activeLayer } = useAnalise();
  const { candidateModel } = useEleicao();
  const { featureByCodeRef, malha } = useSelecao();
  const mapShapes = malha.mapShapes;
  const candidateFocusRef = useRef<string | null>(null);
  useEffect(() => {
    if (!map) return;
    const cidade =
      activeLayer === "candidato" ? candidateModel?.escopoMunicipal ?? null : null;
    if (!cidade) {
      if (candidateFocusRef.current !== null && activeLayer === "candidato") {
        map.panTo(CENTRO_DO_ESTADO);
        map.setZoom(6);
      }
      candidateFocusRef.current = null;
      return;
    }
    if (candidateFocusRef.current === cidade.ibgeCode) return;
    const feature = featureByCodeRef.current.get(cidade.ibgeCode);
    if (!feature) return;
    const bounds = getFeatureBounds(feature);
    if (bounds.isEmpty()) return;
    candidateFocusRef.current = cidade.ibgeCode;
    map.fitBounds(bounds, getMapPadding());
    clampZoomKeepingFocus(map, bounds.getCenter(), 11);
  }, [activeLayer, candidateModel, featureByCodeRef, map, mapShapes]);
}

function ConteudoDoMapa() {
  useMisturaDoMapa(useMap());
  const { camada: activeLayer } = useAnalise();
  const { registrationAnalysis, registrationModel } = useCadastros();
  const { polling, pollingModel } = useLocais();
  const {
    malha,
    searchMarker,
    searchResetKey,
    territorialSelection,
    featureByCodeRef,
    focusFeature,
    clearMapSelection,
    handleMunicipalitySearch,
    handlePlaceSearch,
  } = useSelecao();
  const agentData = useDadosDoAgente();
  const itens = useItensDoMapa();
  const getMunicipalityStyleInputs = useEntradasDeEstilo(itens);
  useEnquadramentoDaCandidata();

  if (malha.loading) {
    return (
      <div className="map-message" role="status" aria-live="polite">
        <LoaderCircle className="spin" size={18} />
        Carregando mapa e indicadores territoriais…
      </div>
    );
  }

  if (malha.error) {
    return (
      <div className="map-message map-message--error" role="alert">
        <AlertTriangle size={18} />
        <span>{malha.error}</span>
        <button type="button" onClick={() => window.location.reload()}>
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <>
      <DestaqueDoMapa getMunicipalityStyleInputs={getMunicipalityStyleInputs} />
      <TerritorialSearch
        municipalities={municipalitySearchOptions}
        disabled={malha.loading}
        resetKey={searchResetKey}
        onMunicipalitySelect={handleMunicipalitySearch}
        onPlaceSelect={handlePlaceSearch}
        onClear={clearMapSelection}
      />
      {/* Depois da busca: os dois dividem --z-controle e, no celular, o painel do agente
          precisa cobrir o aviso da busca, como antes. */}
      <DataAgentChat dados={agentData} />

      {searchMarker && (
        <AdvancedMarker
          position={searchMarker.position}
          title={`${searchMarker.title} — ${searchMarker.address}`}
          zIndex={10}
        >
          <div className="address-marker" aria-label={searchMarker.title}>
            <MapPin size={22} fill="currentColor" />
          </div>
        </AdvancedMarker>
      )}

      {activeLayer === "registration" && !territorialSelection.mapMode && (
        <RegistrationClusters
          clusters={registrationModel.clusters}
          featureByCodeRef={featureByCodeRef}
          focusFeature={focusFeature}
          setGeography={registrationAnalysis.setGeography}
        />
      )}

      {activeLayer === "polling" && !territorialSelection.mapMode && (
        <PollingBubbles
          pollingModel={pollingModel}
          featureByCodeRef={featureByCodeRef}
          focusFeature={focusFeature}
          setMunicipalityId={polling.setMunicipalityId}
        />
      )}

      <CartaoDaCamada />

      <TooltipDoMunicipio itens={itens} />

      {territorialSelection.mapMode ? (
        <button
          className="selection-mode-banner"
          type="button"
          onClick={() => territorialSelection.setMapMode(false)}
          aria-label="Encerrar seleção pelo mapa"
        >
          <ScanLine size={16} />
          <span>Modo recorte · {territorialSelection.ids.length}/30</span>
          <X size={14} />
        </button>
      ) : (
        <div className="map-instructions">
          <MousePointer2 size={16} />
          Clique ou pesquise para abrir um município
        </div>
      )}

      <LegendaDoMapa />
      <MunicipalityPanel />
    </>
  );
}

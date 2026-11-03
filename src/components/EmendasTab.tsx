/**
 * Aba "Emendas" do painel lateral: controles da camada de emendas e o que o mapa pinta.
 */
import { MOEDA_COMPACTA } from "./emendas/aba/comum.tsx";
import type { AnalysisBand } from "../types/analysis";
import { ALL_ANALYSIS_BANDS } from "../utils/analysis/index.ts";
import { ELECTORATE_COLORS } from "../utils/electorate";
import type { EmendasLayerController } from "../hooks/useEmendasLayer";
import { CabecalhoDaAba } from "./emendas/aba/CabecalhoDaAba.tsx";
import { RecorteDasEmendas } from "./emendas/aba/RecorteDasEmendas.tsx";
import { SeletoresDoRecorte } from "./emendas/aba/SeletoresDoRecorte.tsx";
import { PeriodoDasEmendas } from "./emendas/aba/PeriodoDasEmendas.tsx";
import { SituacaoDaCamada } from "./emendas/aba/SituacaoDaCamada.tsx";
import { DetalheDoMunicipio } from "./emendas/aba/DetalheDoMunicipio.tsx";
import { PartidosDoRecorte } from "./emendas/aba/PartidosDoRecorte.tsx";
import { RankingDasEmendas } from "./emendas/aba/RankingDasEmendas.tsx";


function faixaRotulo(thresholds: number[], band: AnalysisBand) {
  if (band === 0) return `Até ${MOEDA_COMPACTA.format(thresholds[0] ?? 0)}`;
  if (band === 4) return `Acima de ${MOEDA_COMPACTA.format(thresholds[3] ?? 0)}`;
  return `${MOEDA_COMPACTA.format(thresholds[band - 1] ?? 0)} a ${MOEDA_COMPACTA.format(
    thresholds[band] ?? 0,
  )}`;
}


type PropsDaAba = {
  controller: EmendasLayerController;
  municipioNome?: string | null;
  onSelectMunicipality: (id: string) => void;
};

function useVisao({
  controller,
  municipioNome,
  onSelectMunicipality,
}: PropsDaAba) {
  const { state, model, partidos, parlamentares, carregando, erro, detalheMunicipio } =
    controller;
  const ranking = Array.from(model.items.values()).slice(0, 30);

  return { controller, municipioNome, onSelectMunicipality, state, model, partidos, parlamentares, carregando, erro, detalheMunicipio, ranking };
}

export type VisaoDaAba = ReturnType<typeof useVisao>;

export function EmendasTab(props: PropsDaAba) {
  const visao = useVisao(props);

  return (
    <div className="emendas-aba">
      <CabecalhoDaAba visao={visao} />

      <RecorteDasEmendas visao={visao} />

      <SeletoresDoRecorte visao={visao} />

      <PeriodoDasEmendas visao={visao} />

      <SituacaoDaCamada visao={visao} />

      <DetalheDoMunicipio visao={visao} />

      <PartidosDoRecorte visao={visao} />

      <RankingDasEmendas visao={visao} />
    </div>
  );
}

export function EmendasLegend({ controller }: { controller: EmendasLayerController }) {
  const { state, model } = controller;
  return (
    <div className="map-legend emendas-legenda">
      <strong className="emendas-legenda__titulo">{model.rotulo}</strong>
      <ul>
        {ALL_ANALYSIS_BANDS.map((band) => {
          const ativa = state.activeBands.includes(band);
          return (
            <li key={band}>
              <button
                type="button"
                className={ativa ? "" : "is-muted"}
                onClick={() => controller.toggleBand(band)}
                aria-pressed={ativa}
                title="Clique para isolar ou ocultar a faixa"
              >
                <span
                  className="emendas-legenda__cor"
                  style={{
                    backgroundColor: (model.paleta ?? ELECTORATE_COLORS)[band],
                  }}
                  aria-hidden
                />
                <span>{faixaRotulo(model.thresholds, band)}</span>
                <small>{model.bandCounts[band]}</small>
              </button>
            </li>
          );
        })}
      </ul>
      {state.activeBands.length < ALL_ANALYSIS_BANDS.length && (
        <button
          type="button"
          className="emendas-legenda__todas"
          onClick={controller.showAllBands}
        >
          Mostrar todas as faixas
        </button>
      )}
    </div>
  );
}

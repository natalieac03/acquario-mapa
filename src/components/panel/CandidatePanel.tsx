/**
 * Aba da candidata: trajetória nominal pleito a pleito; sem trajetória gerada mostra
 * como gerar, com ela o painel completo do pleito em detalhe.
 *
 * - Os DADOS entram por import direto, para não atravessar App e MunicipalityLayer com
 *   um dataset que só esta aba usa. O ESTADO (pleito em detalhe e métrica) vem por
 *   props: é o par que pinta a camada "candidato" e sobrevive à desmontagem da aba.
 * - layerModel é a camada alimentada por este painel; null com trajetória pendente.
 * - A comparação de bairros só junta eleições do MESMO cargo (buildBairroComparisonScope);
 *   com um pleito só daquele cargo a seção diz isso em vez de sumir.
 * - Em pleito de uma cidade só o ranking de municípios teria UMA linha repetindo o
 *   cartão de cima; ali entra o de bairros.
 */
import { dataset, CHART_W, CHART_H, PLOT_LEFT, PLOT_RIGHT, PLOT_TOP, PLOT_BOTTOM } from "./candidata/comum.ts";
import { electorateDataset } from "../../data";
import { useMemo, useState } from "react";
import { ContestCards } from "../ContestCards";
import { TrajetoriaPendente } from "./candidata/TrajetoriaPendente.tsx";
import type {
  CandidateLayerModel,
  CandidateLayerState,
  CandidateContest,
  CandidateRankingMetricId } from "../../types/candidate/index.ts";
import { downloadTextFile } from "../../utils/browser";
import { buildAxisTicks, buildBairroComparisonScope, buildElectorateIndex, buildMunicipioRanking, buildTrajectory, createCandidateRankingCsv, getBairros, getCandidateCsvFilename, getCandidateRankingMetric, getOfficeLabel, isCandidatePendente } from "../../utils/candidate";
import { getMunicipalScope } from "../../utils/candidateStats/index.ts";
import { formatInteger } from "../../utils/electorate";
import { CabecalhoDaCandidata } from "./candidata/CabecalhoDaCandidata.tsx";
import { GraficoDaTrajetoria } from "./candidata/GraficoDaTrajetoria.tsx";
import { PleitoEmDetalhe } from "./candidata/PleitoEmDetalhe.tsx";
import { LeituraDoMapa } from "./candidata/LeituraDoMapa.tsx";
import { RankingDaCandidata } from "./candidata/RankingDaCandidata.tsx";
import { BairrosDaCapital } from "./candidata/BairrosDaCapital.tsx";
import { FonteDaTrajetoria } from "./candidata/FonteDaTrajetoria.tsx";
import { NotaDaTrajetoria } from "./candidata/NotaDaTrajetoria.tsx";


type CandidatePanelProps = {
  state: CandidateLayerState;
  layerModel: CandidateLayerModel | null;
  onContestChange: (contestId: string) => void;
  onMetricChange: (metricId: CandidateRankingMetricId) => void;
};

const electorateSource = electorateDataset;

const RANKING_SIZE = 15;
const BAIRROS_SIZE = 10;



export function CandidatePanel(props: CandidatePanelProps) {
  const contest =
    dataset.contests.find((item) => item.id === props.state.contestId) ??
    dataset.contests[0] ??
    null;
  if (isCandidatePendente(dataset) || contest === null) return <TrajetoriaPendente />;
  return <PainelDaCandidata {...props} contest={contest} />;
}

type PropsDoPainel = CandidatePanelProps & { contest: CandidateContest };

function useVisao({
  state,
  layerModel,
  onContestChange,
  onMetricChange,
  contest,
}: PropsDoPainel) {
  const metricId = state.metricId;
  const [exportMessage, setExportMessage] = useState("");

  const trajectory = useMemo(() => buildTrajectory(dataset), []);
  const electorateIndex = useMemo(
    () => buildElectorateIndex(electorateSource),
    [],
  );
  const ranking = useMemo(
    () =>
      contest
        ? buildMunicipioRanking(contest, metricId, electorateIndex, RANKING_SIZE)
        : [],
    [contest, metricId, electorateIndex],
  );
  const bairroScope = useMemo(
    () => (contest ? buildBairroComparisonScope(dataset, contest) : null),
    [contest],
  );


  const metric = getCandidateRankingMetric(metricId);
  const eleitoradoPendente = electorateIndex === null;
  const maxVotos = Math.max(...trajectory.map((point) => point.votos));
  const ticks = buildAxisTicks(maxVotos);
  const plotW = CHART_W - PLOT_LEFT - PLOT_RIGHT;
  const plotH = CHART_H - PLOT_TOP - PLOT_BOTTOM;
  const band = plotW / trajectory.length;
  const barW = Math.min(24, Math.max(10, band - 14));
  const scaleY = (value: number) =>
    PLOT_TOP + plotH - (maxVotos > 0 ? (value / maxVotos) * plotH : 0);

  const maxRankingValue = ranking.length > 0 ? ranking[0].value : 0;

  const escopo = getMunicipalScope(contest);
  const bairrosAtuais = getBairros(contest)?.slice(0, BAIRROS_SIZE) ?? null;
  const comparacao = bairroScope?.comparacao ?? null;
  const cargoComparado = bairroScope?.officeLabel ?? getOfficeLabel(contest);
  const pleitoUnicoComBairros =
    bairroScope?.pleitos.length === 1 ? bairroScope.pleitos[0] : null;
  const comparacaoBairros = comparacao?.rows.slice(0, BAIRROS_SIZE) ?? null;
  const maxComparacao = comparacaoBairros
    ? Math.max(
        1,
        ...comparacaoBairros.flatMap((row) => [
          row.votosAnterior ?? 0,
          row.votosRecente ?? 0,
        ]),
      )
    : 1;

  const handleExport = () => {
    downloadTextFile(
      createCandidateRankingCsv(metricId, ranking),
      getCandidateCsvFilename(contest, metricId),
      "text/csv;charset=utf-8",
    );
    setExportMessage(`${formatInteger(ranking.length)} municípios exportados.`);
  };

  return { state, layerModel, onContestChange, onMetricChange, contest, metricId, exportMessage, setExportMessage, trajectory, electorateIndex, ranking, bairroScope, metric, eleitoradoPendente, maxVotos, ticks, plotW, plotH, band, barW, scaleY, maxRankingValue, escopo, bairrosAtuais, comparacao, cargoComparado, pleitoUnicoComBairros, comparacaoBairros, maxComparacao, handleExport };
}

export type VisaoDaCandidata = ReturnType<typeof useVisao>;

export function PainelDaCandidata(props: PropsDoPainel) {
  const visao = useVisao(props);

  return (
    <div
      className="sidebar-view candidate-view"
      role="tabpanel"
      id="sidebar-candidate-panel"
    >
      <CabecalhoDaCandidata />

      <GraficoDaTrajetoria visao={visao} />

      <PleitoEmDetalhe visao={visao} />

      <LeituraDoMapa visao={visao} />

      <ContestCards contest={visao.contest} className="candidate-cards" />

      <RankingDaCandidata visao={visao} />

      <BairrosDaCapital visao={visao} />

      <FonteDaTrajetoria />

      <NotaDaTrajetoria />
    </div>
  );
}

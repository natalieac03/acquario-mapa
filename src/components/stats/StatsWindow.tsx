/**
 * Janela Estatísticas: escolhe a visão (carreira, pleito ou "geral:<grupo>") e monta o recorte visível.
 *
 * - Esc fecha; o foco nasce no botão de fechar para o teclado ter porta de saída.
 * - Recortes comparados na visão Geral são guardados POR GRUPO: ir e voltar entre
 *   municipal e federal preserva a seleção, e os ids não são do mesmo universo.
 * - O universo do relatório (reportDataset) depende só do pleito: indicatorId e
 *   rankingMetric NÃO entram nas dependências, porque o que está selecionado na tela
 *   não pode alterar uma linha desse conjunto.
 */
import { CANDIDATA } from "../../config/campanha.ts";
import { ESTADO } from "../../config/estado.ts";
import { BarChart3, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CandidateRankingMetricId, GrowthGroupId, StatsIndicatorId } from "../../types/candidate/index.ts";
import { GrowthView, MAX_RECORTES } from "./GrowthView";
import { downloadTextFile } from "../../utils/browser";
import { buildElectorateIndex, buildMunicipioRanking, buildTrajectory, createCandidateRankingCsv, getCandidateCsvFilename, isCandidatePendente } from "../../utils/candidate";
import { buildCareerOverview, buildGrowthModel, buildScatter, buildStatsProfiles, createGrowthCsv, createScatterCsv, createTrajectoryCsv, getGrowthCsvFilename, getScatterCsvFilename, getTrajectoryCsvFilename, groupContests } from "../../utils/candidateStats/index.ts";
import { formatInteger } from "../../utils/electorate";
import { buildReportDataset } from "../../utils/reportDataset";
import { BarraRelatorio } from "./BarraRelatorio.tsx";
import { ElectionView } from "./ElectionView.tsx";
import { NavegacaoDasEstatisticas } from "./Navegacao.tsx";
import { OverviewView } from "./OverviewView.tsx";
import { RANKING_SIZE, type StatsView, classe, dataset, electorateSource, indicatorSource } from "./comum.ts";
import { type RecorteVisivel, useExportacaoDoRelatorio } from "./useExportacaoDoRelatorio.ts";

const CSV = "text/csv;charset=utf-8";

function useFecharComEsc(onClose: () => void) {
  const fecharRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    fecharRef.current?.focus();
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onClose();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onClose]);
  return fecharRef;
}

function resolverVisao(view: StatsView) {
  const grupoGeral: GrowthGroupId | null =
    view === "geral:municipais"
      ? "municipais"
      : view === "geral:federaisEstaduais"
        ? "federaisEstaduais"
        : null;
  const contest =
    view === "overview" || grupoGeral
      ? null
      : (dataset.contests.find((item) => item.id === view) ?? null);
  return { grupoGeral, contest };
}

function useRecortesDoGrupo(grupoGeral: GrowthGroupId | null) {
  const [recortes, setRecortes] = useState<Record<GrowthGroupId, string[]>>({
    municipais: [],
    federaisEstaduais: [],
  });
  const growth = useMemo(
    () =>
      grupoGeral ? buildGrowthModel(dataset, grupoGeral, recortes[grupoGeral]) : null,
    [grupoGeral, recortes],
  );
  const alternarRecorte = (id: string) => {
    if (!grupoGeral) return;
    setRecortes((atual) => {
      const lista = atual[grupoGeral];
      const proxima = lista.includes(id)
        ? lista.filter((item) => item !== id)
        : lista.length >= MAX_RECORTES
          ? lista
          : [...lista, id];
      return { ...atual, [grupoGeral]: proxima };
    });
  };
  const limparRecortes = () => {
    if (grupoGeral) setRecortes((atual) => ({ ...atual, [grupoGeral]: [] }));
  };
  return { recortes, growth, alternarRecorte, limparRecortes };
}

function EstadoPendente() {
  return (
    <div className={classe("stats-window__body stats-window__body--empty")}>
      <div className={classe("workspace-empty-state stats-empty-state")}>
        <BarChart3 size={26} aria-hidden />
        <strong>Estatísticas ainda não geradas</strong>
        <span>
          Esta janela lê a trajetória nominal da candidata direto dos dados
          abertos do TSE, que ainda não foram baixados nesta instalação.
          Rode <code>bash gerar_dados.sh</code> na raiz do projeto e volte
          aqui.
        </span>
      </div>
    </div>
  );
}

function CabecalhoDaJanela({ onClose, fecharRef }: { onClose: () => void; fecharRef: React.RefObject<HTMLButtonElement | null> }) {
  return (
    <header className={classe("stats-window__header")}>
      <div className={classe("stats-window__title")}>
        <BarChart3 size={18} aria-hidden />
        <div>
          <h2 id="stats-window-title">Estatísticas</h2>
          <span>Campanhas de {CANDIDATA.nomeCompleto} · {ESTADO.nome}</span>
        </div>
      </div>
      <button
        type="button"
        className={classe("stats-window__close")}
        onClick={onClose}
        ref={fecharRef}
      >
        <X size={16} aria-hidden />
        <span>Fechar</span>
      </button>
    </header>
  );
}

export function StatsWindow({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<StatsView>("overview");
  const [rankingMetric, setRankingMetric] =
    useState<CandidateRankingMetricId>("votos");
  const [indicatorId, setIndicatorId] = useState<StatsIndicatorId>("female");
  const fecharRef = useFecharComEsc(onClose);

  const pendente = isCandidatePendente(dataset);
  const groups = useMemo(() => groupContests(dataset), []);
  const overview = useMemo(() => buildCareerOverview(dataset), []);
  const trajectory = useMemo(() => buildTrajectory(dataset), []);
  const profiles = useMemo(() => buildStatsProfiles(indicatorSource), []);
  const electorateIndex = useMemo(
    () => buildElectorateIndex(electorateSource),
    [],
  );
  const { grupoGeral, contest } = resolverVisao(view);
  const { recortes, growth, alternarRecorte, limparRecortes } = useRecortesDoGrupo(grupoGeral);

  const ranking = useMemo(
    () =>
      contest
        ? buildMunicipioRanking(contest, rankingMetric, electorateIndex, RANKING_SIZE)
        : [],
    [contest, rankingMetric, electorateIndex],
  );
  const scatter = useMemo(
    () => (contest ? buildScatter(contest, indicatorId, profiles) : null),
    [contest, indicatorId, profiles],
  );
  const reportDataset = useMemo(
    () => (contest ? buildReportDataset({ contest, source: indicatorSource }) : null),
    [contest],
  );
  const recorte: RecorteVisivel = { grupoGeral, growth, contest, reportDataset, indicatorId, overview, trajectory };
  const exportacao = useExportacaoDoRelatorio(recorte);
  const baixarCsv = (conteudo: string, nome: string, linhas: number) => {
    downloadTextFile(conteudo, nome, CSV);
    exportacao.setExportMessage(`${formatInteger(linhas)} linhas exportadas em CSV.`);
  };

  return (
    <div
      className={classe("stats-window")}
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-window-title"
    >
      <CabecalhoDaJanela onClose={onClose} fecharRef={fecharRef} />
      {pendente ? (
        <EstadoPendente />
      ) : (
        <div className={classe("stats-window__body")}>
          <NavegacaoDasEstatisticas groups={groups} view={view} onSelect={setView} />
          <div className={classe("stats-content")} ref={exportacao.conteudoRef}>
            <BarraRelatorio
              exportando={exportacao.exportando}
              onExportar={exportacao.exportarRelatorio}
              comAnexo={exportacao.comAnexo}
              onAlternarAnexo={exportacao.setComAnexo}
            />
            {grupoGeral && growth ? (
              <GrowthView
                model={growth}
                selecionados={recortes[grupoGeral]}
                onToggle={alternarRecorte}
                onLimpar={limparRecortes}
                onExport={() =>
                  baixarCsv(
                    createGrowthCsv(growth),
                    getGrowthCsvFilename(dataset, grupoGeral),
                    growth.series.reduce((soma, serie) => soma + serie.points.length, 0),
                  )
                }
              />
            ) : contest === null ? (
              <OverviewView
                overview={overview}
                trajectory={trajectory}
                onSelectContest={setView}
                onExport={() =>
                  baixarCsv(createTrajectoryCsv(dataset), getTrajectoryCsvFilename(dataset), dataset.contests.length)
                }
              />
            ) : (
              <ElectionView
                contest={contest}
                ranking={ranking}
                rankingMetric={rankingMetric}
                onRankingMetric={setRankingMetric}
                eleitoradoPendente={electorateIndex === null}
                scatter={scatter}
                indicatorId={indicatorId}
                onIndicator={setIndicatorId}
                onExportRanking={() =>
                  baixarCsv(
                    createCandidateRankingCsv(rankingMetric, ranking),
                    getCandidateCsvFilename(contest, rankingMetric),
                    ranking.length,
                  )
                }
                onExportScatter={() => {
                  if (!scatter) return;
                  baixarCsv(createScatterCsv(scatter), getScatterCsvFilename(contest, indicatorId), scatter.points.length);
                }}
              />
            )}
          </div>
        </div>
      )}

      <div className={classe("sr-only")} role="status" aria-live="polite">
        {exportacao.exportMessage}
      </div>
    </div>
  );
}

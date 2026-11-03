/**
 * Dashboard de um pleito na janela Estatísticas: ranking de municípios e cruzamento com indicadores.
 *
 * - O ranking alterna entre as duas leituras: força bruta (votos) e densidade.
 * - Em pleito de uma cidade só, o ranking de municípios teria uma linha: a tela aponta
 *   o recorte de bairros. E a correlação entre municípios exige cobertura estadual: com
 *   um município não há dispersão nem Pearson, e nada é fabricado no lugar.
 */
import { CANDIDATA } from "../../config/campanha.ts";
import { Download, ListOrdered, ScatterChart } from "lucide-react";
import type { CandidateContest, CandidateRankingMetricId, StatsIndicatorId } from "../../types/candidate/index.ts";
import { ContestCards } from "../ContestCards";
import { buildMunicipioRanking, formatRankingValue, getCandidateRankingMetric, getContestLabel } from "../../utils/candidate";
import { buildScatter, getMunicipalScope, isMunicipalContest, PEARSON_MIN_N } from "../../utils/candidateStats/index.ts";
import { ScatterSection } from "./ScatterSection.tsx";
import { RANKING_SIZE, classe } from "./comum.ts";

type Ranking = ReturnType<typeof buildMunicipioRanking>;

function RankingDeUmaCidade({ nome }: { nome: string }) {
  return (
    <div className={classe("stats-panel")}>
      <div className={classe("stats-panel__heading")}>
        <span>
          <ListOrdered size={14} aria-hidden /> Onde ela foi mais forte
        </span>
      </div>
      <p className={classe("stats-note")}>
        Um ranking de municípios aqui teria uma linha só — {nome} —,
        porque a disputa foi inteira dentro da cidade. O recorte que mostra
        onde ela foi bem é o de <strong>bairros</strong>: veja em{" "}
        <strong>Geral</strong>, no fim deste grupo, para comparar o
        crescimento de cada bairro entre as eleições, ou na aba{" "}
        <strong>{CANDIDATA.rotuloAba}</strong> do painel do mapa, para o retrato deste
        pleito.
      </p>
    </div>
  );
}

function AlternanciaDoRanking({
  rankingMetric,
  onRankingMetric,
  eleitoradoPendente,
}: {
  rankingMetric: CandidateRankingMetricId;
  onRankingMetric: (id: CandidateRankingMetricId) => void;
  eleitoradoPendente: boolean;
}) {
  return (
    <div className={classe("stats-toggle")} role="group" aria-label="Métrica do ranking">
      <button
        type="button"
        className={classe(rankingMetric === "votos" ? "stats-toggle--active" : "")}
        aria-pressed={rankingMetric === "votos"}
        onClick={() => onRankingMetric("votos")}
      >
        Votos absolutos
      </button>
      <button
        type="button"
        className={classe(
          rankingMetric === "votosPorMilEleitores"
            ? "stats-toggle--active"
            : ""
        )}
        aria-pressed={rankingMetric === "votosPorMilEleitores"}
        disabled={eleitoradoPendente}
        title={
          eleitoradoPendente
            ? "Eleitorado ainda não gerado — rode bash gerar_dados.sh"
            : "Votos a cada 1.000 eleitores aptos do município"
        }
        onClick={() => onRankingMetric("votosPorMilEleitores")}
      >
        Votos por 1.000 eleitores
      </button>
    </div>
  );
}

function ListaDoRanking({ ranking, rankingMetric }: { ranking: Ranking; rankingMetric: CandidateRankingMetricId }) {
  const maxRanking = ranking.length > 0 ? ranking[0].value : 0;
  return (
    <div className={classe("stats-ranking")}>
      {ranking.map((row, index) => (
        <div className={classe("stats-ranking__row")} key={row.ibgeCode}>
          <span className={classe("stats-ranking__pos")}>#{index + 1}</span>
          <span className={classe("stats-ranking__name")}>{row.nome}</span>
          <span className={classe("stats-ranking__track")} aria-hidden="true">
            <span
              style={{
                width: `${maxRanking > 0 ? Math.max(1.5, (row.value / maxRanking) * 100) : 0}%`,
              }}
            />
          </span>
          <em className={classe("stats-ranking__value")}>
            {formatRankingValue(rankingMetric, row.value)}
          </em>
        </div>
      ))}
      {ranking.length === 0 && (
        <p className={classe("stats-note")}>
          Nenhum município tem denominador apurado para esta métrica neste
          pleito.
        </p>
      )}
    </div>
  );
}

function PainelDoRanking({
  ranking,
  rankingMetric,
  onRankingMetric,
  eleitoradoPendente,
  onExportRanking,
}: {
  ranking: Ranking;
  rankingMetric: CandidateRankingMetricId;
  onRankingMetric: (id: CandidateRankingMetricId) => void;
  eleitoradoPendente: boolean;
  onExportRanking: () => void;
}) {
  return (
    <div className={classe("stats-panel")}>
      <div className={classe("stats-panel__heading")}>
        <span>
          <ListOrdered size={14} aria-hidden /> Top {RANKING_SIZE} municípios
        </span>
        <button
          type="button"
          className={classe("stats-export")}
          onClick={onExportRanking}
          disabled={ranking.length === 0}
        >
          <Download size={14} aria-hidden /> CSV
        </button>
      </div>
      <AlternanciaDoRanking
        rankingMetric={rankingMetric}
        onRankingMetric={onRankingMetric}
        eleitoradoPendente={eleitoradoPendente}
      />
      <p className={classe("stats-note")}>{getCandidateRankingMetric(rankingMetric).description}</p>
      <ListaDoRanking ranking={ranking} rankingMetric={rankingMetric} />
    </div>
  );
}

function CruzamentoDeUmaCidade() {
  return (
    <div className={classe("stats-panel")}>
      <div className={classe("stats-panel__heading")}>
        <span>
          <ScatterChart size={14} aria-hidden /> Cruzamento com indicadores
        </span>
      </div>
      <p className={classe("stats-note")}>
        Esta disputa aconteceu em uma cidade só, então não existe
        comparação entre municípios para este pleito. Para ver onde {CANDIDATA.nomeTratamento} foi mais forte dentro da cidade,
        use o recorte por bairros na aba <strong>{CANDIDATA.rotuloAba}</strong>{" "}
        do painel do mapa.
      </p>
    </div>
  );
}

export function ElectionView({
  contest,
  ranking,
  rankingMetric,
  onRankingMetric,
  eleitoradoPendente,
  scatter,
  indicatorId,
  onIndicator,
  onExportRanking,
  onExportScatter,
}: {
  contest: CandidateContest;
  ranking: Ranking;
  rankingMetric: CandidateRankingMetricId;
  onRankingMetric: (id: CandidateRankingMetricId) => void;
  eleitoradoPendente: boolean;
  scatter: ReturnType<typeof buildScatter> | null;
  indicatorId: StatsIndicatorId;
  onIndicator: (id: StatsIndicatorId) => void;
  onExportRanking: () => void;
  onExportScatter: () => void;
}) {
  const escopo = getMunicipalScope(contest);
  return (
    <section aria-label={`Dashboard do pleito ${getContestLabel(contest)}`}>
      <p className={classe("stats-lede")}>
        <strong>{getContestLabel(contest)}</strong> ·{" "}
        {contest.candidatura.nomeUrna} · {contest.candidatura.partido}{" "}
        {contest.candidatura.numero}
      </p>

      <p className={classe("stats-note stats-note--intro")}>
        {escopo
          ? `Prefeitura se disputa dentro de uma cidade só, então os cartões abaixo são de ${escopo.nome}: quantos votos ela fez ali, em que posição terminou entre as candidaturas da cidade e quanto isso representa dos votos válidos.`
          : "Os cartões resumem o pleito: quantos votos ela fez, em que posição terminou entre as candidaturas do cargo e quanto da votação veio das maiores cidades."}
      </p>

      <ContestCards
        contest={contest}
        className={classe("stats-cards")}
        cardClassName={classe("stats-card")}
      />

      {escopo ? (
        <RankingDeUmaCidade nome={escopo.nome} />
      ) : (
        <PainelDoRanking
          ranking={ranking}
          rankingMetric={rankingMetric}
          onRankingMetric={onRankingMetric}
          eleitoradoPendente={eleitoradoPendente}
          onExportRanking={onExportRanking}
        />
      )}

      {isMunicipalContest(contest) ? (
        <CruzamentoDeUmaCidade />
      ) : (
        scatter &&
        contest.municipiosComVoto >= PEARSON_MIN_N && (
          <ScatterSection
            scatter={scatter}
            indicatorId={indicatorId}
            onIndicator={onIndicator}
            onExport={onExportScatter}
          />
        )
      )}
    </section>
  );
}

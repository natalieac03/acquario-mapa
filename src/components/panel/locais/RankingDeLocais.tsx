/**
 * Ranking das unidades (locais ou bairros) da camada de locais.
 *
 * - Na medida da candidata, cada linha mostra também a escala complementar: voto
 *   absoluto esconde o colégio pequeno que votou muito nela, densidade esconde o tamanho.
 * - Voto absoluto não tem teto fixo: a barra é relativa ao maior valor do recorte.
 */
import { ArrowDown, ArrowUp, MapPin } from "lucide-react";
import type { AnalysisSortDirection } from "../../../types/analysis";
import type { PollingModel, PollingState } from "../../../types/pollingPlaces";
import { formatDecimal, formatInteger } from "../../../utils/electorate";
import { formatPollingValue, getPollingMaximumValue, getPollingValueRatio } from "../../../utils/pollingPlaces/index.ts";
import { INITIAL_RANKING_SIZE, nomeDasUnidades, type LeituraDaCamada } from "./leitura.ts";

type Unidade = PollingModel["filteredUnits"][number];

function escalaComplementar(unit: Unidade, model: PollingModel, leitura: LeituraDaCamada) {
  if (!leitura.isCandidate) return "";
  if (model.candidateRate) {
    return ` · ${unit.candidateVotes === null ? "fora da disputa" : `${formatInteger(unit.candidateVotes)} votos`}`;
  }
  return ` · ${unit.candidateVotesPerThousand === null ? "sem taxa (sem eleitorado)" : `${formatDecimal(unit.candidateVotesPerThousand)} por mil eleitores`}`;
}

function LinhaDoRanking({
  unit,
  model,
  leitura,
  maximo,
  onSelect,
}: {
  unit: Unidade;
  model: PollingModel;
  leitura: LeituraDaCamada;
  maximo: number;
  onSelect: (ibgeCode: string) => void;
}) {
  return (
    <button type="button" onClick={() => onSelect(unit.ibgeCode)}>
      <span className="analysis-rank-number">#{unit.rank}</span>
      <span className="analysis-rank-main">
        <span>
          <strong>{unit.name}</strong>
          <em>
            {formatPollingValue(model.metric, unit.value, {
              ...leitura.labelOptions,
              inScope: unit.candidateInScope,
            })}
          </em>
        </span>
        <span className="analysis-rank-track" aria-hidden="true">
          <span
            style={{
              width: `${Math.max(7, getPollingValueRatio(model.metric, unit.value, maximo) * 100)}%`,
              backgroundColor: leitura.bandColors[unit.band],
            }}
          />
        </span>
        <small>
          {unit.kind === "place"
            ? `${unit.neighborhood} · ${unit.municipalityName} · ${formatInteger(unit.electorate)} eleitores`
            : `${unit.municipalityName} · ${formatInteger(unit.placeCount)} locais · ${formatInteger(unit.electorate)} eleitores`}
          {escalaComplementar(unit, model, leitura)}
        </small>
      </span>
      <MapPin size={14} />
    </button>
  );
}

function RankingVazio({ model, leitura, onShowAllBands }: { model: PollingModel; leitura: LeituraDaCamada; onShowAllBands: () => void }) {
  const medida = leitura.isCandidate
    ? `voto de ${leitura.candidateName || "a candidata"} nem presença dela na urna`
    : leitura.isPartyShare
      ? "voto apurado"
      : "índice";
  return (
    <div className="analysis-ranking-empty">
      <span>
        {leitura.dataReady
          ? `Nenhum ${model.viewMode === "neighborhoods" ? "bairro" : "local"} com ${medida} no recorte atual.`
          : "Sem dados carregados para esta camada."}
      </span>
      {leitura.dataReady && (
        <button type="button" onClick={onShowAllBands}>
          Mostrar todas as faixas
        </button>
      )}
    </div>
  );
}

export function RankingDeLocais({
  model,
  state,
  leitura,
  verTodos,
  onVerTodos,
  onSortChange,
  onShowAllBands,
  onSelect,
}: {
  model: PollingModel;
  state: PollingState;
  leitura: LeituraDaCamada;
  verTodos: boolean;
  onVerTodos: () => void;
  onSortChange: (direction: AnalysisSortDirection) => void;
  onShowAllBands: () => void;
  onSelect: (ibgeCode: string) => void;
}) {
  const visiveis = verTodos ? model.filteredUnits : model.filteredUnits.slice(0, INITIAL_RANKING_SIZE);
  const maximo = getPollingMaximumValue(model);
  return (
    <section className="analysis-ranking-section">
      <div className="analysis-ranking-header">
        <div>
          <span>Ranking de {nomeDasUnidades(model)}</span>
          <small>
            {leitura.metricShortLabel} · {leitura.scopeName}
          </small>
        </div>
        <div className="analysis-sort" aria-label="Ordem do ranking">
          <button
            type="button"
            className={state.sortDirection === "desc" ? "analysis-sort--active" : ""}
            onClick={() => onSortChange("desc")}
          >
            <ArrowDown size={14} /> Maiores
          </button>
          <button
            type="button"
            className={state.sortDirection === "asc" ? "analysis-sort--active" : ""}
            onClick={() => onSortChange("asc")}
          >
            <ArrowUp size={14} /> Menores
          </button>
        </div>
      </div>
      {model.filteredUnits.length === 0 ? (
        <RankingVazio model={model} leitura={leitura} onShowAllBands={onShowAllBands} />
      ) : (
        <div className="analysis-ranking-list">
          {visiveis.map((unit) => (
            <LinhaDoRanking key={unit.id} unit={unit} model={model} leitura={leitura} maximo={maximo} onSelect={onSelect} />
          ))}
        </div>
      )}
      {model.filteredUnits.length > INITIAL_RANKING_SIZE && (
        <button className="analysis-ranking-toggle" type="button" onClick={onVerTodos}>
          {verTodos
            ? "Mostrar somente os 10 primeiros"
            : `Ver todos os ${formatInteger(model.filteredUnits.length)}`}
        </button>
      )}
    </section>
  );
}

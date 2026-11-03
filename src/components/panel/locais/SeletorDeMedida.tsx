/**
 * Medida da camada de locais e o detalhe dela: a sigla, ou a escala do voto da candidata.
 *
 * - Sem sigla com voto apurado não há percentual: o botão da medida fica desabilitado.
 * - Sem trajetória gerada ou sem pleito dela com cadastro de locais, a medida da
 *   candidata não é oferecida e a tela diz por quê. Nada de dado sintético.
 * - Votos e taxa por 1.000 eleitores são a MESMA medida em duas escalas (a taxa compara
 *   colégio grande com pequeno); trocar muda valor, cor, faixa, ranking e CSV juntos.
 */
import { Vote } from "lucide-react";
import type { PollingMetric, PollingModel } from "../../../types/pollingPlaces";
import { formatPercent } from "../../../utils/electorate";
import { POLLING_METRICS } from "../../../utils/pollingPlaces/index.ts";
import type { LeituraDaCamada } from "./leitura.ts";

const MOTIVO_SEM_CANDIDATA: Record<string, string> = {
  pendente:
    " A trajetória da candidata ainda não foi gerada (rode bash gerar_dados.sh): a medida de votos dela fica indisponível.",
  "sem-recorte":
    " Nenhum pleito da candidata tem cadastro de locais de votação publicado pelo TSE: a medida de votos dela fica indisponível.",
};

function BotoesDeMedida({
  model,
  leitura,
  onMetric,
}: {
  model: PollingModel;
  leitura: LeituraDaCamada;
  onMetric: (metric: PollingMetric) => void;
}) {
  const canUsePartyShare = model.partyOptions.length > 0;
  const canUseCandidate = model.candidateOptions.length > 0;
  return (
    <>
      <div className="registration-filter-grid" role="group" aria-label="Medida da camada">
        {POLLING_METRICS.map((option) => (
          <button
            type="button"
            key={option.id}
            className={model.metric === option.id ? "registration-filter--active" : ""}
            aria-pressed={model.metric === option.id}
            disabled={
              leitura.placesMissing ||
              (option.id === "votoPartido" && !canUsePartyShare) ||
              (option.id === "votosCandidata" && !canUseCandidate)
            }
            onClick={() => onMetric(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <small className="registration-metric-help">
        {POLLING_METRICS.find((option) => option.id === model.metric)?.description}{" "}
        O índice e o percentual por sigla valem para qualquer pleito da lista do
        espectro; o índice é o padrão da camada. Os votos da candidata têm lista
        de eleições própria.
        {!canUsePartyShare
          ? " Sem voto apurado neste pleito, o percentual por sigla fica indisponível."
          : ""}
        {MOTIVO_SEM_CANDIDATA[model.candidateAvailability] ?? ""}
      </small>
    </>
  );
}

function SeletorDeSigla({
  model,
  leitura,
  onParty,
}: {
  model: PollingModel;
  leitura: LeituraDaCamada;
  onParty: (partyCode: string) => void;
}) {
  return (
    <label className="analysis-metric-control">
      <span>
        <Vote size={15} />
        Sigla no mapa
      </span>
      <select
        value={model.partyCode}
        disabled={leitura.placesMissing || model.partyOptions.length === 0}
        onChange={(event) => onParty(event.target.value)}
      >
        {model.partyOptions.length === 0 ? (
          <option value="">Nenhuma sigla com voto apurado</option>
        ) : (
          model.partyOptions.map((option) => (
            <option value={option.code} key={option.code}>
              {option.code} — {formatPercent(option.sharePct)} do estado
            </option>
          ))
        )}
      </select>
      <small>
        {model.partyOptions.length === 0
          ? "Sem votos apurados neste pleito, nenhuma sigla pode ser medida."
          : `Siglas com voto apurado neste pleito, da mais votada para a menos votada. Cada bolha mostra o percentual do ${model.partyCode} sobre os votos apurados naquele ${model.viewMode === "neighborhoods" ? "bairro" : "local"}.`}
      </small>
    </label>
  );
}

function EscalaDaCandidata({
  model,
  leitura,
  onRate,
}: {
  model: PollingModel;
  leitura: LeituraDaCamada;
  onRate: (rate: boolean) => void;
}) {
  return (
    <>
      <div className="registration-filter-grid" role="group" aria-label="Escala do voto da candidata">
        <button
          type="button"
          className={!model.candidateRate ? "registration-filter--active" : ""}
          aria-pressed={!model.candidateRate}
          disabled={leitura.placesMissing}
          onClick={() => onRate(false)}
        >
          Votos no local
        </button>
        <button
          type="button"
          className={model.candidateRate ? "registration-filter--active" : ""}
          aria-pressed={model.candidateRate}
          disabled={leitura.placesMissing}
          onClick={() => onRate(true)}
        >
          Por 1.000 eleitores
        </button>
      </div>
      <small className="registration-metric-help">
        {model.candidateRate
          ? "Votos dela dividídos pelo eleitorado do local, ×1.000: compara colégio grande com colégio pequeno. Local sem eleitorado cadastrado fica sem taxa — nunca com 0."
          : "Votos nominais dela naquele local, como saíram da urna. Para comparar locais de tamanhos diferentes, troque para a taxa por 1.000 eleitores."}
      </small>
    </>
  );
}

export function SeletorDeMedida({
  model,
  leitura,
  onMetric,
  onParty,
  onRate,
}: {
  model: PollingModel;
  leitura: LeituraDaCamada;
  onMetric: (metric: PollingMetric) => void;
  onParty: (partyCode: string) => void;
  onRate: (rate: boolean) => void;
}) {
  return (
    <>
      <BotoesDeMedida model={model} leitura={leitura} onMetric={onMetric} />
      {leitura.isPartyShare && <SeletorDeSigla model={model} leitura={leitura} onParty={onParty} />}
      {leitura.isCandidate && <EscalaDaCandidata model={model} leitura={leitura} onRate={onRate} />}
    </>
  );
}

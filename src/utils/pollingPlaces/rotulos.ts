/**
 * Textos da camada de locais: valores, métricas, faixas, barrinha e descrições.
 *
 * - `rate` = votos dela por 1.000 eleitores; `inScope: false` é o que distingue
 *   "fora da disputa" de "sem denominador". As duas ausências têm palavra própria,
 *   nunca "0": nenhuma é zero voto.
 * - Voto é contagem (inteiro); taxa por mil e percentual são decimais.
 * - Barrinha do ranking: índice em 0–10, percentual em 0–100; o voto dela não tem
 *   teto fixo e a barra é relativa ao maior valor do recorte.
 * - A frase da camada varia com a MEDIDA, nunca com o cargo, e diz qual é a outra
 *   leitura. Com recorte estadual entra o total do pleito: sem ele a soma dos locais
 *   casados pareceria a votação dela, e a diferença (fora do cadastro, voto sem
 *   local) sumiria. A leitura do recorte sempre ressalva que a medida é do LOCAL
 *   onde se vota, não do domicílio de quem vota.
 */
import type { AnalysisBand } from "../../types/analysis";
import type { PollingMetric, PollingViewMode, PollingModel } from "../../types/pollingPlaces";
import { formatDecimal, formatInteger, formatPercent } from "../electorate.ts";
import { getSpectrumBandLabel, getSpectrumRangeLabel } from "../spectrum/index.ts";
import { STATE_LABEL } from "../state.ts";

export type PollingLabelOptions = {
  rate?: boolean;
  nome?: string;
  inScope?: boolean;
};

export function formatPollingValue(
  metric: PollingMetric,
  value: number | null,
  options: PollingLabelOptions = {},
) {
  if (metric === "votosCandidata") {
    if (value === null) {
      if (options.inScope === false) return "Fora da disputa";
      return options.rate ? "Sem eleitorado no local" : "Sem dado";
    }
    return options.rate ? formatDecimal(value) : formatInteger(value);
  }
  if (value === null) {
    return metric === "indice" ? "Sem índice" : "Sem voto apurado";
  }
  return metric === "indice" ? formatDecimal(value) : formatPercent(value);
}

export function getPollingMetricLabel(
  metric: PollingMetric,
  partyCode: string,
  options: PollingLabelOptions = {},
) {
  if (metric === "indice") return "índice ideológico 0–10";
  if (metric === "votosCandidata") {
    const quem = options.nome ? `de ${options.nome}` : "da candidata";
    return options.rate
      ? `votos ${quem} por 1.000 eleitores`
      : `votos ${quem} por local`;
  }
  return partyCode ? `% de voto do ${partyCode}` : "% de voto por sigla";
}

export function getPollingMetricShortLabel(
  metric: PollingMetric,
  partyCode: string,
  options: PollingLabelOptions = {},
) {
  if (metric === "indice") return "índice 0–10";
  if (metric === "votosCandidata") {
    const quem = options.nome ? `de ${options.nome}` : "da candidata";
    return options.rate ? `votos ${quem} por mil eleitores` : `votos ${quem}`;
  }
  return partyCode ? `% do ${partyCode}` : "% por sigla";
}

export function getPollingBandLabel(
  metric: PollingMetric,
  thresholds: number[],
  band: AnalysisBand,
  options: PollingLabelOptions = {},
) {
  return metric === "indice"
    ? getSpectrumBandLabel(band)
    : getPollingRangeLabel(metric, thresholds, band, options);
}

export function getPollingRangeLabel(
  metric: PollingMetric,
  thresholds: number[],
  band: AnalysisBand,
  options: PollingLabelOptions = {},
) {
  if (metric === "indice") {
    return getSpectrumRangeLabel("index", thresholds, band);
  }
  const format = (value: number) =>
    metric === "votosCandidata"
      ? options.rate
        ? formatDecimal(value)
        : formatInteger(value)
      : formatPercent(value);
  if (band === 0) return `Até ${format(thresholds[0] ?? 0)}`;
  if (band === 4) return `Acima de ${format(thresholds[3] ?? 0)}`;
  return `> ${format(thresholds[band - 1] ?? 0)} até ${format(thresholds[band] ?? 0)}`;
}

export function getPollingValueRatio(
  metric: PollingMetric,
  value: number | null,
  maximum = 0,
) {
  if (value === null) return 0;
  const ratio =
    metric === "indice"
      ? value / 10
      : metric === "votosCandidata"
        ? maximum > 0
          ? value / maximum
          : 0
        : value / 100;
  return Math.min(Math.max(ratio, 0), 1);
}

export function getPollingMaximumValue(model: PollingModel) {
  return model.units.reduce(
    (maximum, unit) => (unit.value === null ? maximum : Math.max(maximum, unit.value)),
    0,
  );
}

export function getPollingUnitLabel(viewMode: PollingViewMode) {
  return viewMode === "neighborhoods" ? "bairros" : "locais de votação";
}

export function describePollingLayer(model: PollingModel) {
  if (model.metric === "votosCandidata") {
    const nome = model.candidate?.nomeUrna ?? "a candidata";
    const onde = model.candidate?.municipal
      ? `Ela disputou só em ${model.candidate.scopeLabel}: local fora dessa cidade não recebe zero, recebe "fora da disputa" — ela não estava naquela urna.`
      : "Ela estava na urna em todo o estado, então local sem registro de voto dela é zero de verdade.";
    const escala = model.candidateRate
      ? "Cada bolha mostra os votos dela por 1.000 eleitores do local, para comparar colégio grande com colégio pequeno."
      : "Cada bolha mostra quantos votos ela teve naquele local.";
    return `Recorte submunicipal: os votos nominais de ${nome} em cada local de votação no pleito escolhido, e a soma desses locais por bairro. ${escala} ${onde} Esta medida tem lista de pleitos própria — só as eleições dela com cadastro de locais publicado.`;
  }
  if (model.metric === "indice") {
    return "Recorte submunicipal: o índice ideológico 0–10 calculado sobre os votos apurados em cada local de votação, e a soma desses locais por bairro. É a mesma régua da camada de espectro, aplicada abaixo do município. Para ler distribuição de voto em vez de posição no espectro, troque a medida para o percentual de uma sigla.";
  }
  const party = model.partyCode || "uma sigla";
  return `Recorte submunicipal: quanto do voto apurado em cada local de votação foi para o ${party}, e a soma desses locais por bairro. Aqui o mapa mostra distribuição de voto, não posição no espectro — o índice ideológico 0–10 continua a um clique, na outra medida da camada.`;
}

function escopoDaCandidata(model: PollingModel, scope: string) {
  const nome = model.candidate?.nomeUrna ?? "A candidata";
  const votos = model.summary.candidateVotes;
  if (votos === null) {
    return `${nome} não era candidata em ${scope} neste pleito: ela disputou apenas em ${model.candidate?.scopeLabel ?? "outra cidade"}, então os locais daqui ficam sem valor e fora do ranking — nunca com 0 voto, que diria outra coisa.`;
  }
  const taxa =
    model.summary.candidateVotesPerThousand === null
      ? ""
      : ` — ${formatDecimal(model.summary.candidateVotesPerThousand)} votos por 1.000 eleitores`;
  const noPleito =
    model.municipalityId === null &&
    model.candidate !== null &&
    votos < model.candidate.votesInContest
      ? ` No pleito inteiro ela teve ${formatInteger(model.candidate.votesInContest)} votos: a diferença está nos limites desta leitura.`
      : "";
  return `Nos ${formatInteger(model.summary.placeCount)} locais de votação de ${scope}, ${nome} teve ${formatInteger(votos)} votos${taxa}. Ela teve voto em ${formatInteger(model.summary.candidateUnitsWithVotes)} das ${formatInteger(model.units.length)} unidades do recorte.${noPleito} A medida é do local onde se vota, não do bairro onde se mora.`;
}

function escopoDaSigla(model: PollingModel, scope: string) {
  if (!model.partyCode) {
    return `Nenhum voto apurado nos locais de ${scope} neste pleito: sem denominador não existe percentual, e o recorte fica sem valor — nunca zerado.`;
  }
  if (model.summary.partySharePct === null) {
    return `Nenhum voto apurado nos locais de ${scope} neste pleito: sem denominador não existe percentual do ${model.partyCode}, e o recorte fica fora do ranking — nunca contado como 0%.`;
  }
  return `Nos ${model.summary.placeCount} locais de votação de ${scope}, o ${model.partyCode} teve ${formatPercent(model.summary.partySharePct)} do voto apurado (${formatInteger(model.summary.partyVotes)} de ${formatInteger(model.summary.totalVotes)} votos). O mapa mostra onde essa fatia é maior e onde é menor, local a local. A medida é do local onde se vota, não do bairro onde se mora.`;
}

const TENDENCIA_DO_BLOCO: Record<string, string> = {
  left: "tende a votar em partidos mais à esquerda",
  right: "tende a votar em partidos mais à direita",
};

function escopoDoIndice(model: PollingModel, scope: string) {
  if (model.summary.index === null) {
    return `Nenhum voto apurado nos locais de ${scope} caiu em partido com nota na onda ${model.waveYear} do survey: o recorte fica sem índice, fora do ranking e das faixas.`;
  }
  const tendency =
    (model.summary.block && TENDENCIA_DO_BLOCO[model.summary.block]) ??
    "distribui votos entre partidos de posições opostas, sem predominância clara";
  return `Nos ${model.summary.placeCount} locais de votação de ${scope}, o índice agregado é ${formatDecimal(model.summary.index)} — quem vota nesses locais ${tendency}. A medida é do local onde se vota, não do bairro onde se mora.`;
}

const ESCOPO_POR_METRICA: Record<PollingModel["metric"], (model: PollingModel, scope: string) => string> = {
  votosCandidata: escopoDaCandidata,
  votoPartido: escopoDaSigla,
  indice: escopoDoIndice,
};

export function describePollingScope(model: PollingModel) {
  return ESCOPO_POR_METRICA[model.metric](model, model.municipalityName ?? STATE_LABEL);
}

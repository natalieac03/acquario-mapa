/**
 * Dados de exportação PNG da camada submunicipal (locais de votação).
 * - Não existe malha de local nem de bairro: o PNG usa as geometrias MUNICIPAIS e a
 *   métrica AGREGADA POR MUNICÍPIO (soma dos votos dos locais antes de calcular índice
 *   ou percentual, nunca média de médias). As bolhas por local/bairro ficam só na tela.
 * - O PNG carrega a MESMA medida da tela, uma de três leituras: sigla em foco vira
 *   percentual (rampa sequencial, sem menção a índice ideológico), pleito da candidata
 *   em foco vira voto nominal dela (rampa vermelha), sem nada escolhido é o índice.
 * - As faixas do polígono saem da régua MUNICIPAL do modelo: os cortes das unidades
 *   (voto de um local) pintariam quase tudo na cor mais escura.
 */
import type { AnalysisBand } from "../../types/analysis";
import { ALL_ANALYSIS_BANDS } from "../analysis/index.ts";
import { ESTADO } from "../../config/estado.ts";
import type { PollingModel } from "../../types/pollingPlaces";
import { formatPollingValue, getPollingMetricColors, getPollingRangeLabel } from "../pollingPlaces/index.ts";
import { getSpectrumBandLabel, getSpectrumRangeLabel } from "../spectrum/index.ts";
import { buildBandStyleMap, missingLegendEntry, slugify } from "./estilo.ts";
import { MAP_EXPORT_ATTRIBUTION, type MapExportData, type MapExportLegendEntry } from "./geometria.ts";

type Medida = "candidata" | "partido" | "indice";

type TextosDaMedida = {
  faixa: (model: PollingModel, band: AnalysisBand) => string;
  semValor: string;
  titulo: (model: PollingModel) => string;
  subtitulo: (model: PollingModel) => string;
  arquivo: (model: PollingModel, scope: string) => string;
};

const rotulosDaCandidata = (model: PollingModel) => ({
  rate: model.candidateRate,
  nome: model.candidate?.nomeUrna,
});

const TEXTOS_DA_MEDIDA: Record<Medida, TextosDaMedida> = {
  candidata: {
    faixa: (model, band) =>
      `${getPollingRangeLabel(model.metric, model.municipalityThresholds, band, rotulosDaCandidata(model))}${model.candidateRate ? " por 1.000 eleitores" : " votos no município"}`,
    semValor: "Fora da disputa neste pleito",
    titulo: (model) => {
      const candidateName = model.candidate?.nomeUrna ?? "candidata";
      return model.candidateRate
        ? `Locais de votação · votos de ${candidateName} por 1.000 eleitores`
        : `Locais de votação · votos de ${candidateName}`;
    },
    subtitulo: (model) =>
      `${model.contestLabel} · votos nominais dela somados por município a partir de ${model.summary.placeCount} locais de votação · faixas por quantil`,
    arquivo: (model, scope) =>
      `locais-${model.candidateRate ? "votos-candidata-por-mil" : "votos-candidata"}-${slugify(scope)}-${model.contestId || "pleito"}.png`,
  },
  partido: {
    faixa: (model, band) =>
      `${getPollingRangeLabel(model.metric, model.municipalityThresholds, band)} do voto apurado`,
    semValor: "Sem voto apurado neste pleito",
    titulo: (model) => `Locais de votação · % de voto do ${model.partyCode || "partido"}`,
    subtitulo: (model) =>
      `${model.contestLabel} · percentual sobre os votos apurados · agregado por município a partir de ${model.summary.placeCount} locais de votação`,
    arquivo: (model, scope) =>
      `locais-voto-${slugify(model.partyCode || "partido")}-${slugify(scope)}-${model.contestId || "pleito"}.png`,
  },
  indice: {
    faixa: (model, band) =>
      `${getSpectrumBandLabel(band)} · ${getSpectrumRangeLabel("index", model.municipalityThresholds, band)}`,
    semValor: "Sem índice neste pleito",
    titulo: () => "Locais de votação · índice ideológico",
    subtitulo: (model) =>
      `${model.contestLabel} · onda ${model.waveYear} do survey · agregado por município a partir de ${model.summary.placeCount} locais de votação`,
    arquivo: (model, scope) => `locais-votacao-${slugify(scope)}-${model.contestId || "pleito"}.png`,
  },
};

function medidaDoModelo(model: PollingModel): Medida {
  if (model.metric === "votosCandidata") return "candidata";
  return model.metric === "votoPartido" ? "partido" : "indice";
}

function estilosDosMunicipios(model: PollingModel, colors: readonly string[]) {
  const focusedIds = new Set(
    model.municipalityId ? [model.municipalityId] : model.municipalityAggregates.map((item) => item.ibgeCode),
  );
  return buildBandStyleMap(
    model.municipalityAggregates.map((item) => ({
      id: item.ibgeCode,
      name: item.name,
      value: item.value,
      band: item.band,
      valueLabel: formatPollingValue(model.metric, item.value, {
        ...rotulosDaCandidata(model),
        inScope: item.candidateInScope,
      }),
      focused: focusedIds.has(item.ibgeCode),
    })),
    colors,
  );
}

function legendaDosLocais(model: PollingModel, colors: readonly string[], textos: TextosDaMedida): MapExportLegendEntry[] {
  const bandCounts = ALL_ANALYSIS_BANDS.map(
    (band) =>
      model.municipalityAggregates.filter(
        (item) => item.value !== null && item.band === band,
      ).length,
  );
  const missingCount = model.municipalityAggregates.filter(
    (item) => item.value === null,
  ).length;
  return [
    ...ALL_ANALYSIS_BANDS.map((band) => ({
      color: colors[band],
      label: textos.faixa(model, band),
      count: bandCounts[band] ?? 0,
    })),
    ...missingLegendEntry(textos.semValor, missingCount),
  ];
}

export function buildPollingMapExport(model: PollingModel): MapExportData {
  const textos = TEXTOS_DA_MEDIDA[medidaDoModelo(model)];
  const colors = getPollingMetricColors(model.metric);
  const styleById = estilosDosMunicipios(model, colors);
  const legend = legendaDosLocais(model, colors, textos);
  const scope = model.municipalityName ?? ESTADO.nome;
  return {
    styleById,
    title: textos.titulo(model),
    subtitle: textos.subtitulo(model),
    legend,
    attribution: MAP_EXPORT_ATTRIBUTION,
    filename: textos.arquivo(model, scope),
  };
}

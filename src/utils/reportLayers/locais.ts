/**
 * Tabela e relatório da camada de locais de votação, nas três leituras da aba: voto da
 * candidata, voto de uma sigla ou índice ideológico.
 * - Voto dela: célula vazia = ela não era candidata ali; 0 é zero DE VERDADE. Sem "votos
 *   apurados" (total da urna) nem "partido mais votado": respondem outra pergunta.
 * - Voto de partido: 0 com voto apurado é zero DE VERDADE; sem denominador, o que sai
 *   vazio é o percentual. Sem sigla escolhida, o sufixo do arquivo cai em "indice".
 */
import { ESTADO } from "../../config/estado.ts";
import type { PollingModel } from "../../types/pollingPlaces";
import { type ReportColumn, type ReportDocument, type ReportHighlight, type ReportImage, type ReportTable, highlightValue, slugifyReport } from "../reportModel/index.ts";
import { formatDecimal, formatInteger, formatPercent } from "../electorate.ts";
import { getPollingMetricLabel } from "../pollingPlaces/index.ts";
import { base } from "./base.ts";

type Medida = "candidata" | "partido" | "indice";

type Unidade = PollingModel["filteredUnits"][number];

function medidaDoModelo(model: PollingModel): Medida {
  if (model.metric === "votosCandidata") return "candidata";
  return model.metric === "votoPartido" ? "partido" : "indice";
}

const nomeDaCandidata = (model: PollingModel) => model.candidate?.nomeUrna ?? "candidata";

const COLUNAS_DA_MEDIDA: Record<Medida, (model: PollingModel) => ReportColumn[]> = {
  candidata: (model) => [
    { header: `Votos de ${nomeDaCandidata(model)}`, format: "inteiro" },
    {
      header: "Votos por 1.000 eleitores",
      format: "decimal",
      decimals: 2,
    },
    { header: "Estava na urna", format: "texto", pdfHidden: true },
  ],
  partido: (model) => [
    { header: `Votos ${model.partyCode || "da sigla"}`, format: "inteiro" },
    {
      header: `% ${model.partyCode || "da sigla"}`,
      format: "percentual",
      decimals: 1,
    },
  ],
  indice: () => [
    { header: "Índice ideológico (0–10)", format: "decimal", decimals: 2 },
    { header: "Esquerda", format: "percentual", decimals: 1 },
    { header: "Centro", format: "percentual", decimals: 1 },
    { header: "Direita", format: "percentual", decimals: 1 },
    { header: "Cobertura", format: "percentual", decimals: 1 },
  ],
};

const CELULAS_DA_MEDIDA: Record<Medida, (unit: Unidade) => Array<string | number | null>> = {
  candidata: (unit) => [
    unit.candidateVotes,
    unit.candidateVotesPerThousand,
    unit.candidateInScope ? "Sim" : "Não",
  ],
  partido: (unit) => [unit.partyVotes, unit.partySharePct],
  indice: (unit) => [
    unit.index,
    unit.blockSharePct.left,
    unit.blockSharePct.center,
    unit.blockSharePct.right,
    unit.coveragePct,
  ],
};

const NOTA_DA_MEDIDA: Record<Medida, (model: PollingModel) => string> = {
  candidata: (model) =>
    `Célula de votos vazia significa que ${nomeDaCandidata(model)} não era candidata naquele local (pleito municipal, outra cidade): valor ausente, fora do ranking. Zero votos com ela na urna é zero de verdade.`,
  partido: () =>
    "Percentual vazio significa unidade sem voto apurado (sem denominador). Zero votos da sigla com votos apurados é zero de verdade.",
  indice: () =>
    "Índice vazio significa que nenhum voto da unidade caiu em partido com nota no survey — jamais é zero.",
};

function colunasDaTabela(model: PollingModel, medida: Medida): ReportColumn[] {
  const bairros = model.viewMode === "neighborhoods";
  return [
    { header: "Posição", format: "numero" },
    { header: "Município", format: "texto" },
    { header: "Código IBGE", format: "texto", pdfHidden: true },
    ...(bairros
      ? ([
          { header: "Bairro", format: "texto" },
          { header: "Locais agregados", format: "inteiro" },
        ] satisfies ReportColumn[])
      : ([
          { header: "Local de votação", format: "texto" },
          { header: "Bairro", format: "texto" },
          { header: "Endereço", format: "texto", pdfHidden: true },
          { header: "Zona", format: "numero", pdfHidden: true },
        ] satisfies ReportColumn[])),
    { header: "Seções", format: "inteiro", pdfHidden: true },
    { header: "Eleitorado", format: "inteiro" },
    ...COLUNAS_DA_MEDIDA[medida](model),
    ...(medida === "candidata"
      ? []
      : ([
          { header: "Votos apurados", format: "inteiro" },
          { header: "Partido mais votado", format: "texto" },
        ] satisfies ReportColumn[])),
  ];
}

function linhaDaTabela(unit: Unidade, bairros: boolean, medida: Medida) {
  return [
    unit.rank,
    unit.municipalityName,
    unit.ibgeCode,
    ...(bairros
      ? [unit.neighborhood, unit.placeCount]
      : [unit.name, unit.neighborhood, unit.address, unit.zone]),
    unit.sectionCount,
    unit.electorate,
    ...CELULAS_DA_MEDIDA[medida](unit),
    ...(medida === "candidata" ? [] : [unit.totalVotes, unit.leadingPartyCode]),
  ];
}

function notasDaTabela(model: PollingModel, medida: Medida) {
  return [
    "A medida é do LOCAL ONDE SE VOTA, não do bairro onde se mora: quem vota numa escola pode morar em outro bairro.",
    NOTA_DA_MEDIDA[medida](model),
    `${formatInteger(model.missingValueCount)} unidades do recorte ficaram fora por não terem valor na métrica ativa.`,
    ...(medida === "candidata" && model.candidate
      ? [
          `${formatInteger(model.candidate.unmatchedPlaceCount)} locais com voto dela neste pleito não existem no cadastro de locais (${formatInteger(model.candidate.unmatchedVotes)} votos): ficam fora do mapa e desta tabela, e estão declarados aqui em vez de descartados em silêncio.`,
        ]
      : []),
  ];
}

export function buildPollingTable(model: PollingModel): ReportTable {
  const bairros = model.viewMode === "neighborhoods";
  const medida = medidaDoModelo(model);
  const rotuloMedida = getPollingMetricLabel(model.metric, model.partyCode, {
    rate: model.candidateRate,
    nome: model.candidate?.nomeUrna,
  });
  const escopo = model.municipalityName ?? ESTADO.nome;
  return {
    id: "locais",
    title: bairros ? `Bairros ${model.contestId}` : `Locais ${model.contestId}`,
    subtitle: `${model.contestLabel} · ${escopo} · ${rotuloMedida}`,
    columns: colunasDaTabela(model, medida),
    rows: model.filteredUnits.map((unit) => linhaDaTabela(unit, bairros, medida)),
    notes: notasDaTabela(model, medida),
    source: {
      label: medida === "candidata"
        ? "TSE · Votação nominal por seção da candidata + cadastro de locais de votação"
        : "TSE · Boletins de urna por seção + cadastro de locais de votação",
      detail: `${model.contestLabel}${model.metric === "indice" ? ` · onda ${model.waveYear} do survey` : ""} · ${escopo}`,
      url: "https://dadosabertos.tse.jus.br/dataset/resultados",
    },
  };
}

function medidaNoArquivo(model: PollingModel, medida: Medida) {
  if (medida === "candidata") {
    return model.candidateRate ? "votos-candidata-por-mil" : "votos-candidata";
  }
  return model.metric === "votoPartido" && model.partyCode
    ? `voto-${slugifyReport(model.partyCode)}`
    : "indice";
}

const DESTAQUE_DA_MEDIDA: Record<Medida, (model: PollingModel) => ReportHighlight> = {
  candidata: (model) => ({
    label: `Votos de ${nomeDaCandidata(model)} no recorte`,
    value: highlightValue(model.summary.candidateVotes, formatInteger),
    note:
      model.summary.candidateVotesPerThousand === null
        ? `${model.contestLabel} · votos nominais somados dos locais do recorte`
        : `${formatDecimal(model.summary.candidateVotesPerThousand)} por 1.000 eleitores · ${formatInteger(model.summary.candidateUnitsWithVotes)} unidades com voto dela`,
  }),
  partido: (model) => ({
    label: `% do ${model.partyCode || "partido"} no recorte`,
    value: highlightValue(model.summary.partySharePct, formatPercent),
    note: `${formatInteger(model.summary.partyVotes)} votos da sigla sobre ${formatInteger(model.summary.totalVotes)} apurados`,
  }),
  indice: (model) => ({
    label: "Índice do recorte",
    value: highlightValue(model.summary.index, formatDecimal),
    note: `escala 0–10 · onda ${model.waveYear} do survey`,
  }),
};

function ultimoDestaque(model: PollingModel, medida: Medida): ReportHighlight {
  if (medida === "candidata" && model.candidate) {
    return {
      label: "Locais dela fora do cadastro",
      value: formatInteger(model.candidate.unmatchedPlaceCount),
      note: `${formatInteger(model.candidate.unmatchedVotes)} votos dela sem local no cadastro · ${formatInteger(model.candidate.matchedPlaceCount)} de ${formatInteger(model.candidate.placesInContest)} locais casaram`,
    };
  }
  return {
    label: "Unidades na tabela",
    value: formatInteger(model.filteredUnits.length),
    note: `${formatInteger(model.missingValueCount)} sem valor na métrica ativa ficaram fora`,
  };
}

export function buildPollingReport(input: {
  model: PollingModel;
  generatedAt: Date;
  images?: ReportImage[];
}): ReportDocument {
  const { model } = input;
  const escopo = model.municipalityName ?? ESTADO.nome;
  const modo = model.viewMode === "neighborhoods" ? "bairros" : "locais";
  const medida = medidaDoModelo(model);
  const doc = base({
    filenameBase: `relatorio-${modo}-${medidaNoArquivo(model, medida)}-${slugifyReport(escopo)}-${model.contestId || "pleito"}`,
    title:
      model.viewMode === "neighborhoods"
        ? "Bairros por local de votação"
        : "Locais de votação",
    subtitle: getPollingMetricLabel(model.metric, model.partyCode, {
      rate: model.candidateRate,
      nome: model.candidate?.nomeUrna,
    }),
    scope: `${model.contestLabel} · ${escopo}`,
    generatedAt: input.generatedAt,
    images: input.images,
  });
  return {
    ...doc,
    highlights: [
      DESTAQUE_DA_MEDIDA[medida](model),
      {
        label: "Locais de votação",
        value: formatInteger(model.summary.placeCount),
        note: `${formatInteger(model.summary.mappedPlaceCount)} com coordenada · ${formatInteger(model.summary.neighborhoodCount)} bairros`,
      },
      {
        label: "Eleitorado do recorte",
        value: formatInteger(model.summary.electorate),
        note: `${formatInteger(model.electorateWithoutCoordinate)} em locais sem coordenada`,
      },
      ultimoDestaque(model, medida),
    ],
    tables: [buildPollingTable(model)],
  };
}

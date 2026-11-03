/**
 * Distribuição territorial: as quatro leituras, que não se substituem. Volume é voto
 * absoluto, desempenho relativo é percentual dos válidos, importância para a campanha é
 * a fatia do próprio total e competitividade é a colocação naquela cidade; "forte" nunca
 * significa "muito voto" neste relatório. Escala log só quando o dado pede: todos os
 * valores positivos (log de zero não existe) e razão de pelo menos 50 entre maior e menor.
 */
import { mediana, type ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset, ReportMunicipio } from "../reportDataset.ts";
import type { ReportChart, ReportPanel, ReportSection, ReportSource, ReportTable } from "../reportModel/index.ts";
import { contarMunicipios, inteiro, pct } from "./apoio.ts";

type Leituras = {
  votos: number[];
  percentuais: number[];
  participacoes: number[];
  posicoes: number[];
};

function apurados(valores: Array<number | null>) {
  return valores.filter((valor): valor is number => valor !== null);
}

function leiturasDoTerritorio(municipios: readonly ReportMunicipio[]): Leituras {
  return {
    votos: municipios.map((municipio) => municipio.votos),
    percentuais: apurados(municipios.map((municipio) => municipio.percentualValidos)),
    participacoes: apurados(municipios.map((municipio) => municipio.participacaoNosVotos)),
    posicoes: apurados(municipios.map((municipio) => municipio.posicaoNoMunicipio)),
  };
}

function escalaPara(valores: readonly number[]) {
  const positivos = valores.filter((valor) => valor > 0);
  if (positivos.length !== valores.length || positivos.length === 0) return "linear" as const;
  return Math.max(...positivos) / Math.min(...positivos) >= 50 ? ("log10" as const) : ("linear" as const);
}

function paineisDoTerritorio(leituras: Leituras, total: number): ReportPanel[] {
  const { votos, percentuais, participacoes, posicoes } = leituras;
  return [
    {
      title: "Volume",
      subtitle: "votos apurados no município",
      semDado: 0,
      note: `Mediana de ${inteiro(mediana(votos))} votos por município. Volume é tamanho da votação, não desempenho.`,
      spec: {
        kind: "tira",
        values: votos,
        axis: { label: "Votos apurados", unit: "votos", scale: escalaPara(votos), decimals: 0 },
      },
    },
    {
      title: "Desempenho relativo",
      subtitle: "% dos votos válidos do município",
      semDado: total - percentuais.length,
      note: `Mediana de ${pct(mediana(percentuais))} dos válidos. É a métrica eleitoral principal do relatório.`,
      spec: {
        kind: "tira",
        values: percentuais,
        axis: { label: "% dos válidos", unit: "%", decimals: 1 },
      },
    },
    {
      title: "Importância para a campanha",
      subtitle: "% dos votos da candidatura que vieram do município",
      semDado: total - participacoes.length,
      note: `Mediana de ${pct(mediana(participacoes))} do total da candidatura. Soma 100% entre todos os municípios.`,
      spec: {
        kind: "tira",
        values: participacoes,
        axis: {
          label: "% dos votos da candidatura",
          unit: "% do total",
          scale: escalaPara(participacoes),
          decimals: 2,
        },
      },
    },
    {
      title: "Competitividade",
      subtitle: "colocação da candidatura naquele município",
      semDado: total - posicoes.length,
      note: `Mediana de ${inteiro(mediana(posicoes))}ª colocação. Quanto mais à esquerda, melhor a posição.`,
      spec: {
        kind: "tira",
        values: posicoes,
        axis: { label: "Posição no município", unit: "colocação", decimals: 0, inverted: false },
      },
    },
  ];
}

function graficoDasQuatroLeituras(
  reportDataset: ReportDataset,
  leituras: Leituras,
  fonte: ReportSource,
): ReportChart {
  const total = reportDataset.municipios.length;
  return {
    id: "territorio-quatro-leituras",
    title: "Quatro leituras do mesmo território",
    subtitle: `${reportDataset.electionYear} · ${contarMunicipios(total)} com voto apurado · cada painel tem escala e unidade próprias`,
    legend: [
      {
        label: "metade central dos municípios, com a mediana no traço claro",
        kind: "caixaMediana",
        step: 0,
      },
      { label: "um ponto por município", kind: "ponto", step: 2 },
      { label: "sem dado (não entra no painel)", kind: "barra", cinza: true },
    ],
    description:
      "Cada painel mostra a distribuição de uma leitura diferente entre os municípios: a caixa marca a metade central, o traço branco é a mediana e cada ponto é um município. " +
      "As quatro leituras não se substituem — um município pode estar no alto do volume e no meio do desempenho relativo, e chamá-lo de forte apenas pelo voto absoluto trocaria uma leitura pela outra.",
    semDado: {
      count: total - leituras.percentuais.length,
      label: "municípios sem total de votos válidos apurado",
    },
    source: fonte,
    spec: { kind: "multiplos", panels: paineisDoTerritorio(leituras, total), colunas: 2 },
  };
}

function tabelaCincoMaiores(municipios: readonly ReportMunicipio[], fonte: ReportSource): ReportTable {
  return {
    id: "territorio-cinco-maiores",
    title: "Os cinco maiores em votos, lidos pelas quatro leituras",
    subtitle:
      "O mesmo município ocupa posições diferentes conforme a leitura — volume não é desempenho.",
    columns: [
      { header: "Município", format: "texto" },
      { header: "Votos", format: "inteiro" },
      { header: "% dos válidos", format: "percentual", decimals: 2 },
      { header: "% dos votos da candidatura", format: "percentual", decimals: 2 },
      { header: "Posição no município", format: "numero" },
    ],
    rows: municipios.slice(0, 5).map((municipio) => [
      municipio.nome,
      municipio.votos,
      municipio.percentualValidos,
      municipio.participacaoNosVotos,
      municipio.posicaoNoMunicipio,
    ]),
    notes: [
      "Ordenado por votos absolutos, que é a única ordem que não depende de denominador.",
      "Célula com travessão significa denominador não apurado no município.",
    ],
    source: fonte,
  };
}

export function secaoTerritorio(input: {
  reportDataset: ReportDataset;
  analysis: ReportAnalysis;
  fonteEleitoral: ReportSource;
}): ReportSection {
  const { reportDataset, fonteEleitoral } = input;
  const leituras = leiturasDoTerritorio(reportDataset.municipios);
  return {
    id: "territorio",
    title: "Distribuição territorial",
    subtitle:
      "Volume, desempenho relativo, importância para a campanha e competitividade — quatro perguntas diferentes sobre o mesmo mapa.",
    startsNewPage: true,
    blocks: [
      {
        kind: "lista",
        items: [
          "Volume: quantos votos saíram do município. Depende do tamanho da cidade e não diz nada, sozinho, sobre desempenho.",
          "Desempenho relativo: que fatia dos votos válidos do município foi para a candidatura. É a métrica que os cruzamentos usam.",
          "Importância para a campanha: quanto daquele município pesa no total apurado da candidatura.",
          "Competitividade: em que colocação a candidatura terminou naquela cidade, entre as candidaturas com voto.",
        ],
      },
      { kind: "grafico", chart: graficoDasQuatroLeituras(reportDataset, leituras, fonteEleitoral) },
      { kind: "tabela", table: tabelaCincoMaiores(reportDataset.municipios, fonteEleitoral) },
    ],
  };
}

/**
 * Tabelas do pleito: quadro municipal, resumo executivo (no máximo quatro frases), curva
 * acumulada dos votos sobre todos os municípios e as exclusões, nomeadas uma a uma.
 * O quadro tem uma linha por município com voto apurado, TODAS as métricas como colunas
 * (nunca só a da tela) e é sempre ordenado por VOTOS ABSOLUTOS, a única ordem que não
 * depende de denominador e não exclui ninguém. Célula vazia = denominador não apurado:
 * 0 inventaria desempenho que o TSE não publicou, e a planilha somaria a invenção.
 */
import type { CandidateContest, CandidateDataset } from "../../types/candidate/index.ts";
import { getContestLabel, getOfficeLabel } from "../candidate.ts";
import { formatInteger, formatPercent } from "../electorate.ts";
import type { ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import type { ReportColumn, ReportTable } from "../reportModel/index.ts";
import { fonteTse } from "./base.ts";

const COLUNAS_MUNICIPIOS: ReportColumn[] = [
  { header: "Posição", format: "numero" },
  { header: "Município", format: "texto" },
  { header: "Código IBGE", format: "texto", pdfHidden: true },
  { header: "Votos", format: "inteiro" },
  { header: "% dos válidos", format: "percentual", decimals: 2 },
  { header: "% do partido", format: "percentual", decimals: 2 },
  { header: "Votos por mil eleitores", format: "decimal", decimals: 1 },
  { header: "% dos votos da candidatura", format: "percentual", decimals: 2 },
  { header: "Posição no município", format: "numero" },
  { header: "Eleitorado do município", format: "inteiro", pdfHidden: true },
];

export function buildMunicipiosTable(
  dataset: CandidateDataset,
  contest: CandidateContest,
  reportDataset: ReportDataset,
): ReportTable {
  return {
    id: "municipios",
    title: `Municípios ${contest.electionYear}`,
    subtitle: `${contest.electionYear} · ${getOfficeLabel(contest)} · todos os municípios com voto apurado, do mais votado ao menos votado`,
    columns: COLUNAS_MUNICIPIOS,
    rows: reportDataset.municipios.map((municipio, indice) => [
      indice + 1,
      municipio.nome,
      municipio.ibgeCode,
      municipio.votos,
      municipio.percentualValidos,
      municipio.percentualDoPartido,
      municipio.votosPorMilEleitores,
      municipio.participacaoNosVotos,
      municipio.posicaoNoMunicipio,
      municipio.eleitorado,
    ]),
    notes: [
      "Todas as métricas do município aparecem como coluna. O quadro é ordenado por votos absolutos porque essa é a única ordem que não depende de denominador: assim nenhum município fica de fora por falta de dado em uma métrica específica.",
      "Célula vazia significa denominador não apurado para aquela métrica — não é zero.",
      "O que estiver selecionado na tela não altera este quadro: ele traz o universo inteiro do recorte.",
    ],
    source: fonteTse(
      dataset,
      `${getContestLabel(contest)} · votação nominal por município`,
    ),
  };
}

export function buildResumoTable(
  dataset: CandidateDataset,
  contest: CandidateContest,
  analysis: ReportAnalysis,
): ReportTable {
  const notes = [...analysis.ressalvas];
  if (analysis.notaExclusoes) notes.unshift(analysis.notaExclusoes);
  return {
    id: "resumo",
    title: "Resumo executivo",
    subtitle: `${contest.electionYear} · ${getOfficeLabel(contest)} · números apurados do recorte`,
    columns: [{ header: "Resumo executivo", format: "texto" }],
    rows: analysis.resumo.frases.map((frase) => [frase]),
    notes,
    source: fonteTse(
      dataset,
      `${getContestLabel(contest)} · votação nominal por município`,
    ),
  };
}

export function buildConcentrationTable(
  dataset: CandidateDataset,
  contest: CandidateContest,
  analysis: ReportAnalysis,
): ReportTable {
  const { concentracao } = analysis;
  const pct = (valor: number | null) =>
    valor === null ? "—" : formatPercent(valor);
  return {
    id: "concentracao",
    title: "Concentração dos votos",
    subtitle: `${contest.electionYear} · ${getOfficeLabel(contest)} · curva acumulada por município`,
    columns: [
      { header: "Posição", format: "numero" },
      { header: "Município", format: "texto" },
      { header: "Código IBGE", format: "texto", pdfHidden: true },
      { header: "Votos", format: "inteiro" },
      { header: "% dos votos", format: "percentual", decimals: 2 },
      { header: "% acumulado", format: "percentual", decimals: 2 },
    ],
    rows: concentracao.pontos.map((ponto) => [
      ponto.posicao,
      ponto.nome,
      ponto.ibgeCode,
      ponto.votos,
      ponto.participacaoPct,
      ponto.acumuladoPct,
    ]),
    notes: [
      `Concentração em 5 municípios: ${pct(concentracao.top5Pct)} · em 10: ${pct(concentracao.top10Pct)} · em 20: ${pct(concentracao.top20Pct)}.`,
      concentracao.municipiosParaMetade === null
        ? "Sem votos apurados no recorte, não há curva acumulada."
        : `${formatInteger(concentracao.municipiosParaMetade)} municípios reúnem metade dos votos do pleito.`,
      concentracao.criterio,
      "A curva usa TODOS os municípios com voto apurado, inclusive os que ficaram fora da análise de associação por não terem total de válidos: o voto apurado não depende desse denominador.",
    ],
    source: fonteTse(
      dataset,
      `${getContestLabel(contest)} · votação nominal por município`,
    ),
  };
}

export function buildExclusionTable(
  dataset: CandidateDataset,
  contest: CandidateContest,
  reportDataset: ReportDataset,
): ReportTable | null {
  if (reportDataset.exclusoes.length === 0) return null;
  return {
    id: "exclusoes",
    title: "Municípios fora da análise",
    subtitle: `${contest.electionYear} · ${getOfficeLabel(contest)} · sem denominador para a métrica eleitoral principal`,
    columns: [
      { header: "Município", format: "texto" },
      { header: "Código IBGE", format: "texto", pdfHidden: true },
      { header: "Votos apurados", format: "inteiro" },
      { header: "Por que ficou fora", format: "texto" },
    ],
    rows: reportDataset.exclusoes.map((exclusao) => [
      exclusao.nome,
      exclusao.ibgeCode,
      exclusao.votos,
      exclusao.descricao,
    ]),
    notes: [
      "Estes municípios não entram em nenhuma correlação, comparação de grupos ou quadrante — e não entram valendo zero em lugar nenhum.",
      "Os votos deles continuam contados no total do pleito e na curva de concentração.",
    ],
    source: fonteTse(
      dataset,
      `${getContestLabel(contest)} · votação nominal por município`,
    ),
  };
}

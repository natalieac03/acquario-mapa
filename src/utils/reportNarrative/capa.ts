/**
 * Capa do relatório de um pleito.
 * O aviso de escopo da versão entra ANTES de qualquer número; avisos de exclusão e a linha
 * de fontes fecham a capa quando existem. Fontes: uma linha por FONTE, não por indicador,
 * e aqui a chave é o NOME (o Censo publica duas tabelas e o mesmo rótulo sairia repetido);
 * os endereços continuam distintos na metodologia.
 */
import type { CandidateContest } from "../../types/candidate/index.ts";
import { ESTADO } from "../../config/estado.ts";
import { getOfficeLabel } from "../candidate.ts";
import { pctValidosNoEstado } from "../candidateStats/index.ts";
import { formatInteger } from "../electorate.ts";
import type { ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import { formatGeneratedAt, REPORT_MISSING_TEXT, type ReportBlock, type ReportSection, type ReportSource } from "../reportModel/index.ts";
import { fontesUnicas, inteiro, pct } from "./apoio.ts";

function cartoesDoPleito(
  contest: CandidateContest,
  reportDataset: ReportDataset,
  analysis: ReportAnalysis,
) {
  const { concentracao } = analysis;
  const melhor = [...reportDataset.analiticos].sort(
    (a, b) =>
      (b.percentualValidos as number) - (a.percentualValidos as number) ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  )[0];
  const pctEstado = pctValidosNoEstado(contest);
  const primeiroCorte = Math.min(5, concentracao.municipios);

  return [
    {
      label: "Votos no estado",
      value: inteiro(reportDataset.votosNoPleito),
      note: `votos nominais apurados ${ESTADO.em}`,
    },
    {
      label: "% dos votos válidos",
      value: pct(pctEstado),
      note: "sobre os válidos dos municípios com apuração",
    },
    {
      label: "Posição no pleito",
      value:
        contest.posicaoNoEstado !== null
          ? `${contest.posicaoNoEstado}º`
          : REPORT_MISSING_TEXT,
      note: `de ${formatInteger(contest.candidaturasNoPleito)} candidaturas do cargo`,
    },
    {
      label: "Municípios com voto",
      value: inteiro(reportDataset.municipios.length),
      note: `${formatInteger(reportDataset.analiticos.length)} com percentual dos válidos apurado`,
    },
    {
      label: `Concentração nos ${primeiroCorte} maiores`,
      value: pct(concentracao.top5Pct),
      note: `em 10 municípios ${pct(concentracao.top10Pct)} · em 20 ${pct(concentracao.top20Pct)}`,
    },
    {
      label: "Melhor desempenho relativo",
      value: melhor ? pct(melhor.percentualValidos) : REPORT_MISSING_TEXT,
      note: melhor
        ? `${melhor.nome} · ${formatInteger(melhor.votos)} votos`
        : "nenhum município com denominador apurado",
    },
  ];
}

type EntradaDaCapa = {
  contest: CandidateContest;
  reportDataset: ReportDataset;
  analysis: ReportAnalysis;
  generatedAt: Date;
  fonteEleitoral: ReportSource;
  avisoDeVersao?: { title: string; text: string };
};

function camposDaIdentificacao(input: EntradaDaCapa): ReportBlock {
  const { contest, reportDataset, analysis } = input;
  const candidatura = reportDataset.candidatura;
  return {
    kind: "campos",
    colunas: 3,
    items: [
      { label: "Nome completo", value: candidatura.nomeCompleto },
      { label: "Nome de urna", value: candidatura.nomeUrna },
      { label: "Número", value: candidatura.numero },
      { label: "Partido", value: candidatura.partido },
      { label: "Cargo", value: getOfficeLabel(contest) },
      { label: "Ano da eleição", value: String(reportDataset.electionYear) },
      { label: "Turno", value: `${reportDataset.round}º` },
      { label: "Unidade da federação", value: `${ESTADO.nome} (${ESTADO.uf})` },
      { label: "Resultado", value: candidatura.resultado },
      {
        label: "Municípios analisados",
        value: `${formatInteger(reportDataset.analiticos.length)} de ${formatInteger(reportDataset.municipios.length)}`,
      },
      {
        label: "Indicadores analisados",
        value: `${formatInteger(analysis.indicadores.length)} de ${formatInteger(reportDataset.indicadores.length)}`,
      },
      { label: "Gerado em", value: formatGeneratedAt(input.generatedAt) },
    ],
  };
}

function blocosDeFechamento(input: EntradaDaCapa): ReportBlock[] {
  const { analysis } = input;
  const blocks: ReportBlock[] = [];
  if (analysis.notaExclusoes) {
    blocks.push({
      kind: "aviso",
      title: "Municípios fora da análise",
      text: analysis.notaExclusoes,
    });
  }
  const unicas = fontesUnicas(input.fonteEleitoral, analysis.indicadores.map((item) => item.indicator));
  if (unicas.length > 0) {
    blocks.push({
      kind: "paragrafo",
      tone: "suave",
      text: `Fontes deste relatório: ${[...new Set(unicas.map((item) => item.label))].join(" · ")}. Os endereços completos, clicáveis, estão na página de metodologia.`,
    });
  }
  return blocks;
}

export function secaoCapa(input: EntradaDaCapa): ReportSection {
  const { contest, reportDataset, analysis } = input;
  const aviso = input.avisoDeVersao;
  return {
    id: "capa",
    title: "Identificação do pleito",
    blocks: [
      ...(aviso ? [{ kind: "aviso" as const, title: aviso.title, text: aviso.text }] : []),
      camposDaIdentificacao(input),
      { kind: "subtitulo", text: "Números do pleito" },
      {
        kind: "cartoes",
        colunas: 3,
        items: cartoesDoPleito(contest, reportDataset, analysis),
      },
      { kind: "subtitulo", text: "Resumo da análise" },
      { kind: "lista", items: analysis.resumo.frases },
      ...blocosDeFechamento(input),
    ],
  };
}


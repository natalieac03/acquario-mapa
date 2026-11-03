/**
 * Seções da versão COMPLETA do relatório de um pleito, na ordem em que são lidas.
 * O `activeViewFilter` já chegou em `analysis.indicadores` como ordem e destaque: muda
 * qual capítulo vem primeiro e qual ganha a matriz de quadrantes; nenhuma seção entra ou
 * sai e o título é sempre o geral. Pleito de uma cidade só não tem território,
 * concentração nem cruzamento (existe UM município); a metodologia continua, com as
 * omissões declaradas.
 */
import type { CandidateContest } from "../../types/candidate/index.ts";
import type { ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import type { ReportSection, ReportSource } from "../reportModel/index.ts";
import { secaoCapa } from "./capa.ts";
import { secoesComparativo } from "./comparativo.ts";
import { secoesConcentracao } from "./concentracao.ts";
import { secaoIndicador } from "./indicador.ts";
import { secaoMetodologia } from "./metodologia.ts";
import { secaoTerritorio } from "./territorio.ts";

export function buildContestSections(input: {
  contest: CandidateContest;
  reportDataset: ReportDataset;
  analysis: ReportAnalysis;
  generatedAt: Date;
  fonteEleitoral: ReportSource;
}): ReportSection[] {
  const { reportDataset, analysis } = input;
  const secoes: ReportSection[] = [
    secaoCapa({
      contest: input.contest,
      reportDataset,
      analysis,
      generatedAt: input.generatedAt,
      fonteEleitoral: input.fonteEleitoral,
    }),
  ];

  const territorial = !reportDataset.municipal && reportDataset.municipios.length > 1;

  if (territorial) {
    secoes.push(
      secaoTerritorio({
        reportDataset,
        analysis,
        fonteEleitoral: input.fonteEleitoral,
      }),
    );
    secoes.push(
      ...secoesConcentracao({
        reportDataset,
        analysis,
        fonteEleitoral: input.fonteEleitoral,
      }),
    );
    for (const item of analysis.indicadores) {
      secoes.push(secaoIndicador(item, reportDataset));
    }
    if (analysis.indicadores.length > 0) {
      secoes.push(...secoesComparativo(analysis, reportDataset));
    }
  }

  secoes.push(
    secaoMetodologia({
      contest: input.contest,
      reportDataset,
      analysis,
      fonteEleitoral: input.fonteEleitoral,
    }),
  );
  return secoes;
}


/**
 * O relatório de um pleito: recebe o `reportDataset` COMPLETO e, à parte, o
 * `activeViewFilter`, que decide só a ORDEM dos capítulos e QUAL indicador ganha as tabelas
 * de detalhe. Todo indicador com dado tem capítulo; todo indicador sem dado é declarado.
 * - Título SEMPRE geral (o filtro não rebatiza o documento) e no feminino, como escopo e
 *   nome do arquivo; as CÉLULAS mantêm o cargo como o TSE publica, para rastreabilidade.
 * - Variante (padrão: completa) muda só `sections`, o nome do arquivo e a marca na CAPA
 *   (com a contagem que distingue as versões); tabelas do Excel, omissões e cartões são os
 *   mesmos. Nome distinto por versão: com nome igual viram "relatorio (1).pdf".
 * - Quadro municipal completo vai ao Excel e ao anexo opcional. Pleito de uma cidade só:
 *   quadro e correlação viram omissão declarada (correlação exige dispersão territorial).
 * - Tabelas de detalhe só do indicador em DESTAQUE (decisão de apresentação); quadrantes e
 *   atípicos de todos seguem nas notas e no modelo de análise. `doc.tables` é a planilha,
 *   que o exceljs consome e não tem versão resumida.
 */
import type { CandidateContest, CandidateDataset } from "../../types/candidate/index.ts";
import { ESTADO } from "../../config/estado.ts";
import { getContestLabel, getOfficeLabel } from "../candidate.ts";
import { buildContestCards, getMunicipalScope } from "../candidateStats/index.ts";
import { formatInteger } from "../electorate.ts";
import { buildReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset, ReportViewFilter } from "../reportDataset.ts";
import { buildContestSections, buildContestSummarySections, selecionarIndicadoresResumidos } from "../reportNarrative/index.ts";
import { slugifyReport, type ReportDocument, type ReportImage, type ReportOmission, type ReportTable, type ReportVariant } from "../reportModel/index.ts";
import { baseDocument, fonteTse } from "./base.ts";
import { buildIndicatorTable, buildOutlierTable, buildQuadrantTable } from "./tabelasDoIndicador.ts";
import { buildConcentrationTable, buildExclusionTable, buildMunicipiosTable, buildResumoTable } from "./tabelasDoPleito.ts";

type EntradaDoPleito = {
  dataset: CandidateDataset;
  contest: CandidateContest;
  reportDataset: ReportDataset;
  activeViewFilter?: ReportViewFilter | null;
  generatedAt: Date;
  images?: ReportImage[];
  variante?: ReportVariant;
};

type Analise = ReturnType<typeof buildReportAnalysis>;

type Acumulado = { tables: ReportTable[]; omitted: ReportOmission[] };

function identidadeDoPleito(input: EntradaDoPleito, variante: ReportVariant) {
  const { dataset, contest } = input;
  const escopo = getMunicipalScope(contest);
  const cargoLabel = getOfficeLabel(contest);
  return baseDocument(dataset, {
    filenameBase:
      variante === "resumido"
        ? `relatorio-resumido-${contest.electionYear}-${slugifyReport(cargoLabel)}`
        : `relatorio-${contest.electionYear}-${slugifyReport(cargoLabel)}`,
    title: `Desempenho eleitoral — ${contest.electionYear} · ${cargoLabel}`,
    subtitle: `${contest.candidatura.nomeUrna} · ${contest.candidatura.partido} ${contest.candidatura.numero}`,
    scope: escopo
      ? `${contest.electionYear} · ${cargoLabel} · ${escopo.nome}`
      : `${contest.electionYear} · ${cargoLabel} · ${ESTADO.nome}`,
    generatedAt: input.generatedAt,
    images: input.images,
  });
}

function tabelasDoTerritorio(input: EntradaDoPleito, analysis: Analise, acumulado: Acumulado) {
  const { dataset, contest, reportDataset } = input;
  const escopo = getMunicipalScope(contest);
  if (escopo) {
    acumulado.omitted.push({
      title: "Quadro de municípios",
      reason: `A disputa aconteceu inteira dentro de ${escopo.nome}: um quadro de municípios teria uma linha só. O recorte que informa aqui é o de bairros, na visão Geral.`,
    });
    acumulado.omitted.push({
      title: "Concentração dos votos",
      reason: `Com um município só, a curva acumulada de ${escopo.nome} chegaria a 100% na primeira linha e não descreveria nada.`,
    });
    return null;
  }
  const quadroMunicipal = buildMunicipiosTable(dataset, contest, reportDataset);
  acumulado.tables.push(quadroMunicipal);
  acumulado.tables.push(buildConcentrationTable(dataset, contest, analysis));
  return quadroMunicipal;
}

function tabelasDosIndicadores(input: EntradaDoPleito, analysis: Analise, acumulado: Acumulado) {
  const { contest, reportDataset } = input;
  if (reportDataset.municipal) {
    acumulado.omitted.push({
      title: "Cruzamento com indicadores municipais",
      reason:
        "Esta disputa aconteceu em uma cidade só: não existe comparação entre municípios para este pleito.",
    });
    return;
  }
  for (const item of analysis.indicadores) {
    acumulado.tables.push(buildIndicatorTable(item, contest, reportDataset));
    if (!item.destaque) continue;
    const quadrantes = buildQuadrantTable(item, contest);
    if (quadrantes) acumulado.tables.push(quadrantes);
    const atipicos = buildOutlierTable(item, contest);
    if (atipicos) acumulado.tables.push(atipicos);
  }
  acumulado.omitted.push(...analysis.omissoes);
}

function marcaDaVersao(analysis: Analise, variante: ReportVariant) {
  const comCapitulo =
    variante === "resumido"
      ? selecionarIndicadoresResumidos(analysis.indicadores).length
      : analysis.indicadores.length;
  return variante === "resumido"
    ? `Versão resumida · ${formatInteger(comCapitulo)} de ${formatInteger(analysis.indicadores.length)} indicadores com capítulo`
    : `Versão completa · ${formatInteger(comCapitulo)} indicadores com capítulo`;
}

export function buildContestReport(input: EntradaDoPleito): ReportDocument {
  const { dataset, contest, reportDataset } = input;
  const variante: ReportVariant = input.variante ?? "completo";
  const analysis = buildReportAnalysis({
    dataset: reportDataset,
    activeViewFilter: input.activeViewFilter ?? null,
  });
  const doc = identidadeDoPleito(input, variante);

  const acumulado: Acumulado = { tables: [buildResumoTable(dataset, contest, analysis)], omitted: [] };
  const quadroMunicipal = tabelasDoTerritorio(input, analysis, acumulado);
  const exclusoes = buildExclusionTable(dataset, contest, reportDataset);
  if (exclusoes) acumulado.tables.push(exclusoes);
  tabelasDosIndicadores(input, analysis, acumulado);

  const fonteEleitoral = fonteTse(
    dataset,
    `${getContestLabel(contest)} · votação nominal por município`,
  );
  const narrativa = { contest, reportDataset, analysis, generatedAt: input.generatedAt, fonteEleitoral };

  return {
    ...doc,
    variant: variante,
    versionBadge: marcaDaVersao(analysis, variante),
    highlights: buildContestCards(contest).map((card) => ({
      label: card.titulo,
      value: card.valor,
      note: card.nota,
    })),
    tables: acumulado.tables,
    omitted: acumulado.omitted,
    sections:
      variante === "resumido"
        ? buildContestSummarySections(narrativa)
        : buildContestSections(narrativa),
    ...(quadroMunicipal ? { annexTable: quadroMunicipal } : {}),
  };
}

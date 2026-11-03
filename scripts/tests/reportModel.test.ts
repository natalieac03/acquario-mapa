/**
 * Modelo de relatório (reportModel/reportStats) que alimenta Excel e PDF, com payloads sintéticos
 * no shape de process_candidato_foco.py: não depende de src/data e nenhum teste é pulado. O
 * snapshot territorial tem 12 municípios porque abaixo do mínimo de 10 nenhum indicador entra.
 * 1. Ausência nunca vira zero: null segue null no plano do Excel (célula vazia; 0 faria a coluna
 *    somar mentira) e vira travessão no PDF; zero apurado continua zero; primeira linha de série de
 *    crescimento tem variação vazia; município sem denominador fica no quadro com célula vazia.
 * 2. pt-BR com as casas declaradas; ano sem separador de milhar; coluna texto sem formato numérico
 *    no Excel (código IBGE com zero à esquerda); data e nome de arquivo no fuso de Brasília.
 * 3. Conjunto pendente não vira aba: só a capa, declarado como não gerado. Pleito municipal declara
 *    quadro, concentração e cruzamento como não gerados e mede o cartão pela cidade.
 * 4. Nome de arquivo, aba (limites do Excel, únicos) e recorte batem com a tela; trajetória em ordem
 *    cronológica sem total (votos de eleições diferentes não se somam); código IBGE e eleitorado só
 *    no Excel; cruzamento declara exclusões e ressalvas; texto do PDF troca o que cp1252 não tem.
 */
import assert from "node:assert/strict";
import test from "node:test";
import type {
  CandidateContest,
  CandidateDataset,
  CandidateMunicipio,
  StatsIndicatorSource,
} from "../../src/types/candidate/index.ts";
import { buildGrowthModel } from "../../src/utils/candidateStats/index.ts";
import { buildCareerOverview } from "../../src/utils/candidateStats/index.ts";
import { buildTrajectory } from "../../src/utils/candidate.ts";
import {
  buildReportDataset,
  type ReportDataset,
} from "../../src/utils/reportDataset.ts";
import { buildReportAnalysis } from "../../src/utils/reportAnalysis/index.ts";
import { toPdfText, getPdfColumns } from "../../src/utils/exportPdf.ts";
import {
  buildCoverBlocks,
  buildReportFilename,
  buildWorkbookPlan,
  computeColumnWidths,
  formatGeneratedAt,
  formatReportCell,
  getExcelNumberFormat,
  hasExportableContent,
  resolveSheetNames,
  sanitizeSheetName,
  type ReportColumn,
  type ReportDocument,
  type ReportTable,
} from "../../src/utils/reportModel/index.ts";
import {
  buildContestReport,
  buildGrowthReport,
  buildIndicatorTable,
  buildMunicipiosTable,
  buildTrajectoryReport,
} from "../../src/utils/reportStats/index.ts";
import { ESTADO } from "../../src/config/estado.ts";

const AGORA = new Date("2026-08-17T17:32:00Z");

function municipio(
  nome: string,
  votos: number,
  overrides: Partial<CandidateMunicipio> = {},
): CandidateMunicipio {
  return {
    nome,
    votos,
    validos: votos * 4,
    percentualValidos: 25,
    votosDoPartido: votos * 2,
    percentualDoPartido: 50,
    posicaoNoMunicipio: 3,
    candidaturasComVoto: 12,
    ...overrides,
  };
}

function contest(
  id: string,
  electionYear: number,
  overrides: Partial<CandidateContest> = {},
): CandidateContest {
  return {
    id,
    electionYear,
    officeCode: 6,
    officeName: "Deputado Federal",
    round: 1,
    candidatura: {
      sqCandidato: "1",
      nomeCompleto: "ADRIANA ACCORSI",
      nomeUrna: "Dra. Adriana Accorsi",
      partido: "PT",
      numero: "1313",
      situacaoCandidatura: "Deferido",
      resultado: "Eleita por QP",
    },
    votosNoEstado: 96000,
    posicaoNoEstado: 4,
    candidaturasNoPleito: 627,
    municipiosComVoto: 3,
    concentracaoPercentual: { top5: 71.5, top10: 82.25, top20: 90 },
    votosSemLocalDeVotacao: 0,
    temRecorteSubmunicipal: false,
    municipios: {
      "5208707": municipio("Goiânia", 40000),
      "5201405": municipio("Anápolis", 12000),
      "5212501": municipio("Luziânia", 4000),
    },
    locais: null,
    bairros: null,
    ...overrides,
  };
}

function dataset(): CandidateDataset {
  return {
    metadata: {
      schemaVersion: 1,
      state: "GO",
      slug: "adriana-accorsi",
      pleitos: 2,
      anos: [2018, 2022],
      cargos: ["Deputado Federal"],
      source: "TSE · Resultados por município",
      sourceUrl: "https://dadosabertos.tse.jus.br/",
    },
    contests: [
      contest("2018-6-1", 2018, { votosNoEstado: 60000 }),
      contest("2022-6-1", 2022),
    ],
  };
}

function datasetPendente(): CandidateDataset {
  return {
    metadata: {
      schemaVersion: 1,
      state: "GO",
      slug: "adriana-accorsi",
      status: "pendente",
      pleitos: 0,
      anos: [],
      cargos: [],
    },
    contests: [],
  };
}

function fonteIndicadores(): StatsIndicatorSource {
  const municipalities: StatsIndicatorSource["electorate"]["municipalities"] = {};
  const literacy: StatsIndicatorSource["literacy"]["municipalities"] = {};
  for (let indice = 0; indice < 12; indice += 1) {
    const ibge = `52000${String(indice).padStart(2, "0")}`;
    const eleitorado = 10_000 + indice * 900;
    municipalities[ibge] = {
      name: `Município ${indice}`,
      electorate: eleitorado,
      gender: {
        female: Math.round(eleitorado * (0.48 + indice * 0.004)),
        male: Math.round(eleitorado * 0.45),
        notInformed: 0,
      },
    };
    literacy[ibge] = {
      literate15Plus: Math.round(eleitorado * (0.9 + indice * 0.005)),
      population15Plus: eleitorado,
      literacyRate: 90 + indice * 0.5,
    };
  }
  for (const [ibge, nome] of [
    ["5208707", "Goiânia"],
    ["5201405", "Anápolis"],
    ["5212501", "Luziânia"],
  ]) {
    municipalities[ibge] = {
      name: nome,
      electorate: 200_000,
      gender: { female: 104_000, male: 96_000, notInformed: 0 },
    };
    literacy[ibge] = {
      literate15Plus: 190_000,
      population15Plus: 200_000,
      literacyRate: 95,
    };
  }
  return {
    electorate: { metadata: {}, municipalities },
    age: { metadata: {}, municipalities: {} },
    literacy: { metadata: {}, municipalities: literacy },
  };
}

function contestAmplo(): CandidateContest {
  const municipios: CandidateContest["municipios"] = {};
  for (let indice = 0; indice < 12; indice += 1) {
    const ibge = `52000${String(indice).padStart(2, "0")}`;
    municipios[ibge] = municipio(`Município ${indice}`, 1000 + indice * 120, {
      percentualValidos: 2 + indice * 0.3,
    });
  }
  return contest("2022-6-1", 2022, { municipios, municipiosComVoto: 12 });
}

function universo(contestAlvo: CandidateContest = contestAmplo()): ReportDataset {
  return buildReportDataset({
    contest: contestAlvo,
    source: fonteIndicadores(),
  });
}

test("célula nula vira vazio no plano do Excel, nunca 0", () => {
  const table: ReportTable = {
    id: "t",
    title: "Bairros",
    columns: [
      { header: "Bairro", format: "texto" },
      { header: "Votos", format: "inteiro" },
      { header: "Variação", format: "percentual", decimals: 1 },
    ],
    rows: [
      ["Setor Sul", 1200, 12.5],
      ["Campinas", null, null],
      ["Vila Nova", 0, 0],
    ],
    source: { label: "TSE" },
  };
  const plan = buildWorkbookPlan({
    filenameBase: "teste",
    title: "T",
    subtitle: "S",
    scope: "R",
    candidatura: "C",
    estado: "Goiás",
    generatedAt: AGORA,
    highlights: [],
    tables: [table],
    omitted: [],
    images: [],
    attribution: "A",
  });
  const sheet = plan.sheets[1];
  assert.equal(sheet.kind, "dados");
  if (sheet.kind !== "dados") return;
  assert.deepEqual(sheet.table.rows[1], ["Campinas", null, null]);
  assert.deepEqual(sheet.table.rows[2], ["Vila Nova", 0, 0]);
});

test("célula nula vira travessão no texto do PDF, nunca 0", () => {
  const coluna: ReportColumn = { header: "Votos", format: "inteiro" };
  assert.equal(formatReportCell(null, coluna), "—");
  assert.equal(formatReportCell(0, coluna), "0");
  assert.equal(formatReportCell("", coluna), "—");
  assert.equal(
    formatReportCell(null, { header: "%", format: "percentual", decimals: 2 }),
    "—",
  );
});

test("número e percentual saem em pt-BR com as casas declaradas", () => {
  assert.equal(
    formatReportCell(1234567, { header: "Votos", format: "inteiro" }),
    "1.234.567",
  );
  assert.equal(formatReportCell(2024, { header: "Ano", format: "numero" }), "2024");
  assert.equal(
    formatReportCell(25.456, {
      header: "%",
      format: "percentual",
      decimals: 2,
    }),
    "25,46%",
  );
  assert.equal(
    formatReportCell(25.44, { header: "%", format: "percentual", decimals: 1 }),
    "25,4%",
  );
  assert.equal(
    formatReportCell(7.5, { header: "Índice", format: "decimal", decimals: 2 }),
    "7,50",
  );
});

test("formato numérico do Excel declara as mesmas casas", () => {
  assert.equal(
    getExcelNumberFormat({ header: "a", format: "inteiro" }),
    "[$-416]#,##0",
  );
  assert.equal(getExcelNumberFormat({ header: "a", format: "numero" }), "0");
  assert.equal(
    getExcelNumberFormat({ header: "a", format: "percentual", decimals: 2 }),
    '[$-416]#,##0.00"%"',
  );
  assert.equal(
    getExcelNumberFormat({ header: "a", format: "decimal", decimals: 1 }),
    "[$-416]#,##0.0",
  );
  assert.equal(getExcelNumberFormat({ header: "a", format: "texto" }), null);
});

test("data de geração e nome de arquivo usam o fuso de Brasília", () => {
  assert.equal(formatGeneratedAt(AGORA), "17/08/2026 às 14:32 (horário de Brasília)");
  const doc = buildTrajectoryReport({
    dataset: dataset(),
    overview: buildCareerOverview(dataset()),
    trajectory: buildTrajectory(dataset()),
    generatedAt: AGORA,
  });
  assert.equal(
    buildReportFilename(doc, "xlsx"),
    "relatorio-trajetoria-adriana-accorsi-2026-08-17.xlsx",
  );
  assert.equal(
    buildReportFilename(doc, "pdf"),
    "relatorio-trajetoria-adriana-accorsi-2026-08-17.pdf",
  );
});

test("nome de aba respeita os limites do Excel e continua único", () => {
  assert.equal(sanitizeSheetName("Municípios 2022 / 1º turno"), "Municípios 2022 1º turno");
  assert.equal(
    sanitizeSheetName(
      "Cruzamento com indicadores municipais e socioeconômicos do Censo",
    ).length,
    31,
  );
  assert.deepEqual(resolveSheetNames(["Trajetória", "Trajetória", "Trajetória"]), [
    "Trajetória",
    "Trajetória (2)",
    "Trajetória (3)",
  ]);
});

test("dataset pendente não gera aba de dados — sai declarado como não gerado", () => {
  const doc = buildTrajectoryReport({
    dataset: datasetPendente(),
    overview: buildCareerOverview(datasetPendente()),
    trajectory: [],
    generatedAt: AGORA,
  });
  assert.deepEqual(doc.tables, []);
  assert.equal(doc.omitted.length, 1);
  assert.match(doc.omitted[0].reason, /gerar_dados\.sh/);
  assert.equal(hasExportableContent(doc), false);

  const plan = buildWorkbookPlan(doc);
  assert.equal(plan.sheets.length, 1);
  assert.equal(plan.sheets[0].kind, "capa");
  const capa = buildCoverBlocks(doc);
  const secoes = capa.filter((bloco) => bloco.kind === "secao");
  assert.ok(
    secoes.some((bloco) => bloco.kind === "secao" && bloco.text === "Conjuntos não gerados"),
  );
});

test("pleito municipal declara o ranking e o cruzamento como não gerados", () => {
  const base = dataset();
  const municipal = contest("2024-11-1", 2024, {
    officeCode: 11,
    officeName: "Prefeito",
    votosNoEstado: 168000,
    municipiosComVoto: 1,
    municipios: { "5208707": municipio("Goiânia", 168000) },
  });
  const doc = buildContestReport({
    dataset: base,
    contest: municipal,
    reportDataset: universo(municipal),
    generatedAt: AGORA,
  });
  assert.deepEqual(
    doc.tables.map((tabela) => tabela.id),
    ["resumo"],
  );
  assert.equal(doc.omitted.length, 3);
  assert.match(doc.omitted[0].reason, /Goiânia/);
  assert.equal(doc.highlights[0].label, "Votos em Goiânia");
});

test("relatório da trajetória monta capa, cartões e a tabela do recorte", () => {
  const base = dataset();
  const doc = buildTrajectoryReport({
    dataset: base,
    overview: buildCareerOverview(base),
    trajectory: buildTrajectory(base),
    generatedAt: AGORA,
  });
  assert.equal(doc.candidatura, "Dra. Adriana Accorsi · PT");
  assert.equal(doc.estado, ESTADO.nome);
  assert.equal(doc.tables.length, 1);

  const tabela = doc.tables[0];
  assert.deepEqual(
    tabela.columns.map((coluna) => coluna.header),
    [
      "Ano",
      "Cargo",
      "Turno",
      "Partido",
      "Resultado",
      "Votos no estado",
      "Municípios com voto",
    ],
  );
  assert.deepEqual(tabela.rows[0][0], 2018);
  assert.deepEqual(tabela.rows[1][0], 2022);
  assert.equal(tabela.rows.length, 2);

  const capa = buildCoverBlocks(doc);
  const procedencia = capa.find(
    (bloco) =>
      bloco.kind === "tabela" && bloco.headers[0] === "Aba",
  );
  assert.ok(procedencia && procedencia.kind === "tabela");
  if (procedencia.kind !== "tabela") return;
  assert.deepEqual(procedencia.rows[0], [
    "Trajetória",
    "Trajetória",
    "TSE · Resultados por município",
    "Votação nominal por município · 2018, 2022",
    "https://dadosabertos.tse.jus.br/",
  ]);
});

test("quadro municipal mantém ausências vazias e leva as técnicas só ao Excel", () => {
  const semDenominador = contest("2022-6-1", 2022, {
    municipios: {
      "5208707": municipio("Goiânia", 40000),
      "5212501": municipio("Luziânia", 4000, {
        percentualValidos: null,
        percentualDoPartido: null,
        posicaoNoMunicipio: null,
      }),
    },
  });
  const tabela = buildMunicipiosTable(
    dataset(),
    semDenominador,
    universo(semDenominador),
  );
  const luziania = tabela.rows[1];
  assert.equal(luziania[1], "Luziânia");
  assert.equal(luziania[3], 4000);
  assert.equal(luziania[4], null, "% dos válidos ausente fica vazio, nunca 0");
  assert.equal(luziania[5], null, "% do partido ausente fica vazio, nunca 0");
  assert.equal(luziania[8], null, "posição não apurada fica vazia");

  const colunasPdf = getPdfColumns(tabela).map((coluna) => coluna.header);
  assert.deepEqual(colunasPdf, [
    "Posição",
    "Município",
    "Votos",
    "% dos válidos",
    "% do partido",
    "Votos por mil eleitores",
    "% dos votos da candidatura",
    "Posição no município",
  ]);
  assert.ok(
    tabela.columns.some(
      (coluna) => coluna.header === "Código IBGE" && coluna.pdfHidden,
    ),
  );
});

test("capítulo de cruzamento declara exclusões, estatística e as ressalvas", () => {
  const alvo = contestAmplo();
  alvo.municipios["5200003"] = municipio("Município 3", 1360, {
    percentualValidos: null,
  });
  const reportDataset = universo(alvo);
  const analysis = buildReportAnalysis({ dataset: reportDataset });
  const feminino = analysis.indicadores.find(
    (item) => item.indicator.id === "female",
  );
  assert.ok(feminino, "o percentual feminino tem dado neste recorte");
  if (!feminino) return;

  const tabela = buildIndicatorTable(feminino, alvo, reportDataset);
  assert.equal(tabela.rows.length, reportDataset.analiticos.length);
  const notas = (tabela.notes ?? []).join(" ");
  assert.match(notas, /Ficaram fora deste cruzamento/);
  assert.match(notas, /sem total de válidos apurado/);
  assert.match(notas, /Correlação não implica causalidade/);
  assert.match(
    notas,
    /não revelam o perfil individual de quem votou na candidatura/,
  );
  assert.match(notas, /Spearman/);
});

test("crescimento deixa vazio o pleito sem apuração do recorte", () => {
  const base = dataset();
  base.contests[0].bairros = null;
  const model = buildGrowthModel(base, "federaisEstaduais", ["ibge:5212501"]);
  assert.ok(model);
  if (!model) return;
  const doc = buildGrowthReport({
    dataset: base,
    grupo: "federaisEstaduais",
    model,
    generatedAt: AGORA,
  });
  const tabela = doc.tables[0];
  const colunaVotos = tabela.columns.findIndex(
    (coluna) => coluna.header === "Votos",
  );
  const colunaVariacao = tabela.columns.findIndex((coluna) =>
    coluna.header.startsWith("Variação"),
  );
  assert.equal(tabela.rows[0][colunaVariacao], null);
  assert.equal(typeof tabela.rows[0][colunaVotos], "number");
  assert.equal(
    buildReportFilename(doc, "xlsx"),
    "relatorio-crescimento-adriana-accorsi-federais-estaduais-2026-08-17.xlsx",
  );
});

test("largura da coluna acompanha o conteúdo já formatado", () => {
  const table: ReportTable = {
    id: "t",
    title: "T",
    columns: [
      { header: "UF", format: "texto" },
      { header: "Votos", format: "inteiro" },
    ],
    rows: [["Aparecida de Goiânia", 1234567]],
    source: { label: "TSE" },
  };
  const [largaUf, largaVotos] = computeColumnWidths(table);
  assert.ok(largaUf >= 22, `esperava >= 22, veio ${largaUf}`);
  assert.equal(largaVotos, 11);
});

test("texto do PDF preserva a acentuação e transcreve o que a fonte não tem", () => {
  assert.equal(
    toPdfText("Goiânia · Anápolis · Luziânia — eleição, índice, ação"),
    "Goiânia · Anápolis · Luziânia — eleição, índice, ação",
  );
  assert.equal(toPdfText("2016 → 2020"), "2016 -> 2020");
  assert.equal(toPdfText("índice 0–10 “aspas”"), "índice 0–10 “aspas”");
});

test("documento sem nenhuma linha não é exportável", () => {
  const doc: ReportDocument = {
    filenameBase: "vazio",
    title: "T",
    subtitle: "S",
    scope: "R",
    candidatura: "C",
    estado: "Goiás",
    generatedAt: AGORA,
    highlights: [],
    tables: [
      {
        id: "t",
        title: "T",
        columns: [{ header: "A", format: "texto" }],
        rows: [],
        source: { label: "TSE" },
      },
    ],
    omitted: [],
    images: [],
    attribution: "A",
  };
  assert.equal(hasExportableContent(doc), false);
});

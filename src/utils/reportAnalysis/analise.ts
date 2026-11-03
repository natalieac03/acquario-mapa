/**
 * Monta a ReportAnalysis completa do pleito e reúne todo texto que ela gera.
 * - `activeViewFilter` é o ÚNICO ponto de entrada do estado da interface e só escolhe
 *   ordem e destaque: não acrescenta nem remove indicador, município ou número.
 * - `featuredIndicator` é null quando a tela não tem seleção com dado; `indicadores` traz
 *   uma análise por indicador DISPONÍVEL, destaque primeiro; os sem dado suficiente viram
 *   `omissoes`, com motivo. Junto vão as duas ressalvas obrigatórias.
 * - Municípios fora por falta de denominador são contados em `municipiosExcluidos`, e
 *   `notaExclusoes` (a frase que declara a exclusão) fica vazia quando não houve nenhuma.
 * - `collectAnalysisTexts` junta todo texto gerado: é o que o teste de vocabulário varre.
 *   A coleta mora aqui, e não no teste, para campo de texto novo entrar na varredura
 *   junto com o campo.
 */
import { formatInteger } from "../electorate.ts";
import { getAvailableIndicators, getFeaturedIndicator, buildIndicatorOmissions, orderIndicators, type ReportDataset, type ReportViewFilter } from "../reportDataset.ts";
import type { IndicatorMetadata } from "../reportIndicators.ts";
import type { ReportOmission } from "../reportModel/index.ts";
import { type ConcentrationAnalysis, buildConcentration } from "./concentracao.ts";
import { type IndicatorAnalysis, analyzeIndicator, contarMunicipios } from "./indicador.ts";
import { RESSALVAS_OBRIGATORIAS } from "./ressalvas.ts";
import { type ExecutiveSummary, buildExecutiveSummary } from "./resumo.ts";

export type ReportAnalysis = {
  dataset: ReportDataset;
  featuredIndicator: IndicatorMetadata | null;
  indicadores: IndicatorAnalysis[];
  concentracao: ConcentrationAnalysis;
  resumo: ExecutiveSummary;
  omissoes: ReportOmission[];
  ressalvas: string[];
  municipiosExcluidos: number;
  notaExclusoes: string;
};

export function buildReportAnalysis(input: {
  dataset: ReportDataset;
  activeViewFilter?: ReportViewFilter | null;
}): ReportAnalysis {
  const { dataset } = input;
  const filtro = input.activeViewFilter ?? null;
  const featured = getFeaturedIndicator(dataset, filtro);
  const disponiveis = orderIndicators(
    getAvailableIndicators(dataset),
    featured?.id ?? null,
  );
  const indicadores = disponiveis.map((item) =>
    analyzeIndicator({
      dataset,
      indicator: item.indicator,
      destaque: item.id === featured?.id,
    }),
  );
  const concentracao = buildConcentration(dataset);
  const excluidos = dataset.exclusoes.length;

  return {
    dataset,
    featuredIndicator: featured,
    indicadores,
    concentracao,
    resumo: buildExecutiveSummary({ dataset, concentracao }),
    omissoes: buildIndicatorOmissions(dataset),
    ressalvas: [...RESSALVAS_OBRIGATORIAS],
    municipiosExcluidos: excluidos,
    notaExclusoes:
      excluidos === 0
        ? ""
        : `${formatInteger(excluidos)} de ` +
          `${contarMunicipios(dataset.municipios.length)} ${excluidos === 1 ? "ficou" : "ficaram"} fora ` +
          "da análise de associação por não ter total de votos válidos " +
          "apurado. Os votos seguem contados no total do pleito e na " +
          "concentração, e nada entra em cálculo nenhum valendo zero.",
  };
}

export function collectAnalysisTexts(analysis: ReportAnalysis): string[] {
  const textos: string[] = [
    ...analysis.resumo.frases,
    ...analysis.ressalvas,
    analysis.notaExclusoes,
    analysis.concentracao.criterio,
    ...analysis.omissoes.flatMap((omissao) => [omissao.title, omissao.reason]),
    ...analysis.dataset.exclusoes.map((exclusao) => exclusao.descricao),
  ];
  for (const item of analysis.indicadores) {
    textos.push(item.interpretacao);
    textos.push(item.classificacao.label);
    textos.push(item.classificacao.criterio);
    textos.push(item.atipicos.criterio);
    textos.push(item.compatibilidade.notice);
    textos.push(...item.ressalvas);
    if (item.grupos) {
      textos.push(item.grupos.criterio);
      textos.push(...item.grupos.grupos.map((grupo) => grupo.label));
    }
    if (item.quadrantes) {
      textos.push(item.quadrantes.criterio);
      textos.push(...item.quadrantes.quadrantes.map((quadrante) => quadrante.label));
    }
    textos.push(...item.atipicos.municipios.map((municipio) => municipio.sentido));
  }
  return textos.filter((texto) => texto.trim() !== "");
}


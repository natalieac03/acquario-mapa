/**
 * Ferramenta `ranking_indicador`: municípios ordenados por um indicador da aba
 * Análise.
 *
 * - Mesmo motor, estado e ordenação da aba Análise; nada é recalculado aqui, e é
 *   isso que garante que o número do chat bate com o do mapa.
 * - O recorte por municípios filtra as LINHAS, nunca o ranking: a posição continua
 *   sendo a do estado inteiro, igual à do mapa.
 * - Sem nenhum município com dado a mediana do estado não existe: null, nunca 0.
 */
import type { AnalysisMetricId, AnalysisModel } from "../../../types/analysis";
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  RespostaFerramenta,
} from "../../../types/agent";
import {
  ALL_ANALYSIS_BANDS,
  buildAnalysisModel,
  formatAnalysisMetricValue,
  getAnalysisMetric,
} from "../../analysis/index.ts";
import { truncar } from "../avisos.ts";
import { arredondar } from "../comum.ts";
import {
  direcaoDaOrdem,
  resolverLimite,
  resolverOrdem,
  resolverRecorteDeMunicipios,
} from "../resolvers.ts";

type ItemDoRanking = AnalysisModel["filteredItems"][number];

function linhaDoRanking(item: ItemDoRanking, indicador: AnalysisMetricId) {
  return {
    posicaoEstado: item.rank,
    codigoIbge: item.municipality.ibgeCode,
    codigoTse: item.municipality.tseCode,
    municipio: item.municipality.name,
    valor: arredondar(item.value),
    valorFormatado: formatAnalysisMetricValue(indicador, item.value),
    faixa: item.band + 1,
    eleitorado: item.municipality.electorate,
  };
}

export async function executarRankingIndicador(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  const indicador = argumentos.indicador as AnalysisMetricId;
  const metrica = getAnalysisMetric(indicador);
  const ordem = resolverOrdem(argumentos.ordem);
  const avisos: string[] = [];

  const modelo = buildAnalysisModel(
    contexto.municipios,
    { metricId: indicador, activeBands: [...ALL_ANALYSIS_BANDS], sortDirection: direcaoDaOrdem(ordem) },
    contexto.eleitoradoEstadual,
  );

  let itens = modelo.filteredItems;
  const filtro = resolverRecorteDeMunicipios(contexto, argumentos.municipios, avisos);
  if (filtro && "falha" in filtro) return filtro.falha;
  if (filtro) {
    itens = itens.filter((item) => filtro.codigos.has(item.municipality.ibgeCode));
    const comDado = new Set(modelo.allItems.map((item) => item.municipality.ibgeCode));
    const semDado = filtro.municipios.filter((municipio) => !comDado.has(municipio.ibgeCode));
    if (semDado.length > 0) {
      avisos.push(
        `Sem dado de "${metrica.label}" (valor null, fora do ranking): ${semDado.map((municipio) => municipio.name).join(", ")}.`,
      );
    }
  }

  if (modelo.missingMunicipalityCount > 0) {
    avisos.push(
      `${modelo.missingMunicipalityCount} de ${contexto.municipios.length} municípios não têm dado de "${metrica.label}" e ficaram fora do ranking — valor null, nunca zero.`,
    );
  }

  const recorte = truncar(itens, resolverLimite(argumentos.limite), avisos, "municípios");
  return {
    ok: true,
    tipo: "ranking_indicador",
    total: itens.length,
    dados: recorte.map((item) => linhaDoRanking(item, indicador)),
    fonte: {
      descricao: `${metrica.sourceLabel} — ${metrica.label} (${metrica.unit})`,
      ano: metrica.referenceYear,
      url: metrica.sourceUrl,
    },
    avisos,
    resumo: {
      indicador,
      rotulo: metrica.label,
      unidade: metrica.unit,
      ordem,
      municipiosComDado: modelo.allItems.length,
      municipiosSemDado: modelo.missingMunicipalityCount,
      medianaEstado: modelo.allItems.length > 0 ? arredondar(modelo.median) : null,
    },
  };
}

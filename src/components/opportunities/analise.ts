/**
 * A análise inteira da janela Oportunidades, de uma vez: pleitos escolhidos,
 * métricas, âncoras, similaridade, classificação, insumos por tipo,
 * agrupamento e gate. null quando os dados ainda não foram gerados.
 *
 * - A similaridade de cada território é calculada numa passada só e serve à
 *   classificação e ao mapa de similaridades.
 * - Comparecimento não existe em nenhum snapshot: fica null de propósito e
 *   avaliarInsumos mostra "incalculável", não "nenhum município encontrado".
 * - A escolha do par de pleitos é de utils/opportunityInputs.ts: cobertura
 *   territorial primeiro, recência depois.
 */
import { ESTADO } from "../../config/estado.ts";
import type { ContestMetrics } from "../../types/opportunity";
import {
  padronizar,
  testarValoresDeK,
  type ClusterPoint,
} from "../../utils/clustering.ts";
import { crossValidate, type ModelObservation } from "../../utils/expectedPerformance.ts";
import { buildContestMetrics } from "../../utils/opportunity.ts";
import { CRITERIOS, decidir } from "../../utils/opportunityGate.ts";
import { classifyTerritory, groupByType, LIMIARES, selectAnchors, type OpportunityClassification } from "../../utils/opportunityTypes.ts";
import { avaliarInsumos, diagnosticarLimiares, selecionarPleitos, type InsumosPorTipo } from "../../utils/opportunityInputs.ts";
import { buildFeatureMatrix, similarityToAnchors, territorioDaMatriz } from "../../utils/territoryFeatures.ts";
import { DADOS_PENDENTES, ageStructure, candidato, electorate, literacy, socioeconomic } from "./comum.ts";

type Selecao = NonNullable<ReturnType<typeof selecionarPleitos>>;
type Matriz = ReturnType<typeof buildFeatureMatrix>;

function metricasDosPleitos(selecao: Selecao) {
  const eleitoradoIndex = Object.fromEntries(
    Object.entries(electorate.municipalities ?? {}).map(([ibge, dados]) => [
      ibge,
      (dados as { electorate: number }).electorate,
    ]),
  );

  const atual: ContestMetrics = buildContestMetrics(
    selecao.atual,
    eleitoradoIndex,
  );
  const anterior = selecao.anterior
    ? buildContestMetrics(selecao.anterior, eleitoradoIndex)
    : null;
  return { atual, anterior };
}

function similaridadesAsAncoras(
  atual: ContestMetrics,
  codigosAncora: string[],
  matriz: Matriz,
) {
  return new Map<string, number | null>(
    atual.territorios.map((territorio) => [
      territorio.ibgeCode,
      similarityToAnchors(territorio.ibgeCode, codigosAncora, matriz)
        .similaridade,
    ]),
  );
}

function classificar(
  { atual, anterior }: ReturnType<typeof metricasDosPleitos>,
  similaridadePorIbge: Map<string, number | null>,
  avisoDeComparacao: Selecao["avisoDeComparacao"],
): OpportunityClassification[] {
  const anterioresPorIbge = new Map(
    (anterior?.territorios ?? []).map((t) => [t.ibgeCode, t]),
  );
  return atual.territorios.map(
    (territorio) =>
      classifyTerritory({
        ibgeCode: territorio.ibgeCode,
        nome: territorio.nome,
        atual: territorio,
        anterior: anterioresPorIbge.get(territorio.ibgeCode) ?? null,
        similaridade: similaridadePorIbge.get(territorio.ibgeCode) ?? null,
        comparecimento: null,
        comparecimentoReferencia: null,
        avisoDeComparacao,
      }),
  );
}

function agruparTerritorios(matriz: Matriz, featureIds: string[]) {
  const completos = matriz.territorios.filter((territorio) =>
    featureIds.every((id) => territorio.valores[id] !== null),
  );

  let melhorCluster = null;
  let pontos: ClusterPoint[] = [];
  if (completos.length > 5) {
    const { padronizadas } = padronizar(
      completos.map((t) => featureIds.map((id) => t.valores[id] as number)),
    );
    pontos = completos.map((territorio, indice) => ({
      id: territorio.ibgeCode,
      valores: padronizadas[indice],
    }));
    melhorCluster = testarValoresDeK(pontos, { semente: 42 })[0] ?? null;
  }
  return { completos, pontos, melhorCluster };
}

function observacoesDoModelo(
  atual: ContestMetrics,
  matriz: Matriz,
  featureIds: string[],
): ModelObservation[] {
  return atual.territorios
    .filter((territorio) => territorio.taxaSuavizada !== null && territorio.validos > 0)
    .map((territorio) => {
      const features = territorioDaMatriz(matriz, territorio.ibgeCode);
      return {
        id: territorio.ibgeCode,
        features: featureIds.map((id) => features?.valores[id] ?? null),
        taxa: territorio.taxaSuavizada as number,
        peso: territorio.validos,
      };
    });
}

export function analisarOportunidades() {
  if (DADOS_PENDENTES) return null;

  const selecao = selecionarPleitos(candidato, ESTADO.municipios);
  if (selecao === null) return null;

  const metricas = metricasDosPleitos(selecao);
  const { atual } = metricas;
  const ancoras = selectAnchors(atual);
  const matriz = buildFeatureMatrix({
    socioeconomic,
    ageStructure,
    literacy,
    electorate,
  });
  const similaridadePorIbge = similaridadesAsAncoras(
    atual,
    ancoras.map((a) => a.ibgeCode),
    matriz,
  );
  const classificacoes = classificar(metricas, similaridadePorIbge, selecao.avisoDeComparacao);

  const insumos: InsumosPorTipo = avaliarInsumos({
    selecao,
    metricas: atual,
    ancoras,
    territoriosComSimilaridade: [...similaridadePorIbge.values()].filter(
      (valor) => valor !== null,
    ).length,
    territoriosComComparecimento: 0,
  });

  const featureIds = matriz.definicoes.map((definicao) => definicao.id);
  const { completos, pontos, melhorCluster } = agruparTerritorios(matriz, featureIds);
  const validacao = crossValidate(observacoesDoModelo(atual, matriz, featureIds), featureIds);
  const gate = decidir(
    melhorCluster,
    completos.length,
    validacao,
    CRITERIOS,
    pontos.length > 0 ? pontos : undefined,
  );

  return {
    atual,
    selecao,
    insumos,
    diagnostico: diagnosticarLimiares(atual, similaridadePorIbge, LIMIARES),
    ancoras,
    matriz,
    gate,
    classificacoes,
    grupos: groupByType(classificacoes),
    similaridades: similaridadePorIbge,
  };
}

export type AnaliseDeOportunidades = NonNullable<ReturnType<typeof analisarOportunidades>>;

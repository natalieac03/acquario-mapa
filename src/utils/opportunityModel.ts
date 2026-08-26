/**
 * A análise de oportunidades, calculada UMA vez por sessão.
 *
 * POR QUE ESTE MÓDULO EXISTE
 * --------------------------
 * A análise inteira — seleção de pleitos, métricas beta-binomiais, âncoras,
 * similaridade de Gower, classificação nos sete tipos, gate estatístico — é
 * função pura dos snapshots estáticos importados abaixo. Nada dela depende de
 * estado de interface. Ela nasceu dentro de um `useMemo` da janela de
 * Oportunidades, o que a prendia ao ciclo de vida daquela janela: quando o
 * mapa e a aba do painel passaram a precisar do mesmo resultado, a escolha
 * era recalcular (246 territórios × 20 âncoras × 14 variáveis, mais de uma
 * vez) ou compartilhar. Este módulo compartilha: um singleton preguiçoso, no
 * nível do módulo, que qualquer consumidor lê pelo mesmo caminho.
 *
 * Preguiçoso de propósito: quem nunca abre Oportunidades não paga o cálculo.
 */

import ageStructureJson from "../data/age-structure.json";
import candidatoJson from "../data/candidato/candidata-principal.json";
import electorateJson from "../data/electorate.json";
import literacyJson from "../data/literacy.json";
import socioeconomicJson from "../data/socioeconomic.json";
import { ESTADO } from "../config/estado.ts";
import type { AgeStructureDataset } from "../types/ageStructure";
import type { CandidateDataset } from "../types/candidate";
import type { ElectorateDataset } from "../types/electorate";
import type { LiteracyDataset } from "../types/literacy";
import type { ContestMetrics } from "../types/opportunity";
import type { SocioeconomicDataset } from "../types/socioeconomic";
import {
  padronizar,
  testarValoresDeK,
  type ClusterPoint,
} from "./clustering.ts";
import { crossValidate, type ModelObservation } from "./expectedPerformance.ts";
import { buildContestMetrics } from "./opportunity.ts";
import { CRITERIOS, decidir } from "./opportunityGate.ts";
import {
  classifyTerritory,
  groupByType,
  LIMIARES,
  selectAnchors,
  type OpportunityClassification,
} from "./opportunityTypes.ts";
import {
  avaliarInsumos,
  diagnosticarLimiares,
  selecionarPleitos,
} from "./opportunityInputs.ts";
import {
  buildFeatureMatrix,
  similarityToAnchors,
} from "./territoryFeatures.ts";

const candidato = candidatoJson as unknown as CandidateDataset;
const socioeconomic = socioeconomicJson as unknown as SocioeconomicDataset;
const ageStructure = ageStructureJson as unknown as AgeStructureDataset;
const literacy = literacyJson as unknown as LiteracyDataset;
const electorate = electorateJson as unknown as ElectorateDataset;

function pendente(dataset: { metadata?: { status?: string } } | null): boolean {
  return !dataset || dataset.metadata?.status === "pendente";
}

/** Verdadeiro quando falta insumo para a análise sequer começar. */
export const OPORTUNIDADES_PENDENTES =
  pendente(candidato) ||
  pendente(socioeconomic as never) ||
  pendente(electorate as never) ||
  (candidato.contests?.length ?? 0) === 0;

export type OpportunityAnalysis = NonNullable<
  ReturnType<typeof computeOpportunityAnalysis>
>;

function computeOpportunityAnalysis() {
  if (OPORTUNIDADES_PENDENTES) return null;

  // A escolha do par de pleitos mora em `utils/opportunityInputs.ts`, não
  // aqui: a regra anterior ("o cargo com mais pleitos no snapshot") elegia,
  // nesta instalação, as três candidaturas a Prefeito — todas de um único
  // município. A aba analisaria uma cidade e chamaria o resultado de mapa
  // do estado. Cobertura territorial primeiro, recência depois.
  const selecao = selecionarPleitos(candidato, ESTADO.municipios);
  if (selecao === null) return null;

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

  const ancoras = selectAnchors(atual);
  const matriz = buildFeatureMatrix({
    socioeconomic,
    ageStructure,
    literacy,
    electorate,
  });

  const anterioresPorIbge = new Map(
    (anterior?.territorios ?? []).map((t) => [t.ibgeCode, t]),
  );
  const codigosAncora = ancoras.map((a) => a.ibgeCode);

  // Uma passada só: a versão anterior calculava a similaridade de cada
  // território duas vezes — uma para classificar, outra para o mapa de
  // similaridades logo abaixo. Com 246 territórios × 20 âncoras × 14
  // variáveis, era o dobro do trabalho para o mesmo número.
  const similaridadePorIbge = new Map<string, number | null>(
    atual.territorios.map((territorio) => [
      territorio.ibgeCode,
      similarityToAnchors(territorio.ibgeCode, codigosAncora, matriz)
        .similaridade,
    ]),
  );

  const classificacoes: OpportunityClassification[] = atual.territorios.map(
    (territorio) =>
      classifyTerritory({
        ibgeCode: territorio.ibgeCode,
        nome: territorio.nome,
        atual: territorio,
        anterior: anterioresPorIbge.get(territorio.ibgeCode) ?? null,
        similaridade: similaridadePorIbge.get(territorio.ibgeCode) ?? null,
        // Comparecimento não existe em nenhum snapshot deste projeto. Fica
        // null de propósito, e `avaliarInsumos` transforma essa ausência em
        // "incalculável" na tela, em vez de "nenhum município encontrado".
        comparecimento: null,
        comparecimentoReferencia: null,
        avisoDeComparacao: selecao.avisoDeComparacao,
      }),
  );

  const insumos = avaliarInsumos({
    selecao,
    metricas: atual,
    ancoras,
    territoriosComSimilaridade: [...similaridadePorIbge.values()].filter(
      (valor) => valor !== null,
    ).length,
    territoriosComComparecimento: 0,
  });

  const featureIds = matriz.definicoes.map((definicao) => definicao.id);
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

  const observacoes: ModelObservation[] = atual.territorios
    .filter(
      (territorio) =>
        territorio.taxaSuavizada !== null && territorio.validos > 0,
    )
    .map((territorio) => {
      const features = matriz.territorios.find(
        (t) => t.ibgeCode === territorio.ibgeCode,
      );
      return {
        id: territorio.ibgeCode,
        features: featureIds.map((id) => features?.valores[id] ?? null),
        taxa: territorio.taxaSuavizada as number,
        peso: territorio.validos,
      };
    });

  const validacao = crossValidate(observacoes, featureIds);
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

let cache: OpportunityAnalysis | null | undefined;

/**
 * Devolve a análise, calculando na primeira chamada e reaproveitando depois.
 * `null` significa insumo pendente — o consumidor decide como declarar isso.
 */
export function getOpportunityAnalysis(): OpportunityAnalysis | null {
  if (cache === undefined) cache = computeOpportunityAnalysis();
  return cache;
}

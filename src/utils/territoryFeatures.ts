/**
 * Matriz de características territoriais e similaridade de Gower, só em escala MUNICIPAL
 * (o IBGE é por município; seção × município mistura universos, e o módulo diz isso).
 * territorioDaMatriz busca por código IBGE num índice por matriz (primeira ocorrência).
 * - Gower, não euclidiana: unidades incomparáveis, cada diferença dividida pelo intervalo
 *   observado. Ausente (null, nunca zero) em qualquer lado sai da conta e do denominador,
 *   peso redistribuído (zero diria "iguais", um diria "opostos"); nada comparável dá null.
 *   Variável constante no estado fica de fora (inflaria a similaridade de todo par).
 * - Features: percentuais e razões, não contagens (tamanho é tratado à parte); quatro das
 *   cinco faixas etárias (somam 100%) e só a taxa de alfabetização, para não contar a
 *   mesma informação duas vezes. Raça, deficiência e nome social ficam FORA por recusa
 *   deliberada de usar atributo sensível como sinal político. Cada uma leva fonte e ano.
 * - minimoDeFeatures descarta pares quase todo ausentes (98% por acaso). Similaridade 0-100
 *   contra âncoras de desempenho comprovado mede "parecido com as bases" sem clusterizar.
 */
import type { AgeStructureDataset } from "../types/ageStructure";
import type { ElectorateDataset } from "../types/electorate";
import type { LiteracyDataset } from "../types/literacy";
import type { SocioeconomicDataset } from "../types/socioeconomic";

export type FeatureDefinition = {
  id: string;
  label: string;
  fonte: string;
  peso: number;
};

export type TerritoryFeatures = {
  ibgeCode: string;
  nome: string;
  valores: Record<string, number | null>;
};

export type FeatureMatrix = {
  definicoes: FeatureDefinition[];
  territorios: TerritoryFeatures[];
  intervalos: Record<string, { min: number; max: number } | null>;
  cobertura: Record<string, number>;
};

export type SimilarityDetail = {
  featureId: string;
  label: string;
  distancia: number;
  valorA: number | null;
  valorB: number | null;
};

export type SimilarityResult = {
  ibgeCode: string;
  nome: string;
  similaridade: number;
  featuresComparadas: number;
  featuresAusentes: number;
  aproximam: SimilarityDetail[];
  afastam: SimilarityDetail[];
};

export const FEATURES: FeatureDefinition[] = [
  { id: "densidade", label: "Densidade demográfica", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "pibPerCapita", label: "PIB per capita", fonte: "IBGE 2023", peso: 1 },
  { id: "salarioMedio", label: "Salário médio formal", fonte: "IBGE 2024", peso: 1 },
  { id: "ocupacao", label: "População ocupada", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "baixaRenda", label: "População de baixa renda", fonte: "IBGE 2010", peso: 1 },
  { id: "escolarizacao", label: "Escolarização 6–14", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "saneamento", label: "Saneamento adequado", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "alfabetizacao", label: "Alfabetização 15+", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "jovens18a24", label: "Faixa 18–24 anos", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "adultos25a39", label: "Faixa 25–39 anos", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "adultos40a59", label: "Faixa 40–59 anos", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "idosos60mais", label: "Faixa 60+ anos", fonte: "IBGE Censo 2022", peso: 1 },
  { id: "eleitoradoSobrePop", label: "Eleitorado sobre população", fonte: "TSE + IBGE", peso: 1 },
  { id: "biometria", label: "Cobertura de biometria", fonte: "TSE", peso: 1 },
];

function razao(numerador: number | null | undefined, denominador: number | null | undefined): number | null {
  if (numerador === null || numerador === undefined) return null;
  if (denominador === null || denominador === undefined || denominador <= 0) return null;
  const valor = numerador / denominador;
  return Number.isFinite(valor) ? valor : null;
}

type Fontes = Parameters<typeof buildFeatureMatrix>[0];
type ValoresSocio = NonNullable<Fontes["socioeconomic"]>["municipalities"][string]["values"];
type Idade = NonNullable<Fontes["ageStructure"]>["municipalities"][string];

function doSnapshotSocioeconomico(socio: ValoresSocio | null) {
  return {
    densidade: socio?.populationDensity ?? null,
    pibPerCapita: socio?.gdpPerCapita ?? null,
    salarioMedio: socio?.formalAverageSalary ?? null,
    ocupacao: socio?.occupiedPopulation ?? null,
    baixaRenda: socio?.lowIncomePopulation ?? null,
    escolarizacao: socio?.schoolAttendance ?? null,
    saneamento: socio?.adequateSanitation ?? null,
  };
}

function daEstruturaEtaria(idade: Idade | null) {
  const pop16 = idade?.population16Plus ?? null;
  return {
    jovens18a24: razao(idade?.bands?.a18to24, pop16),
    adultos25a39: razao(idade?.bands?.a25to39, pop16),
    adultos40a59: razao(idade?.bands?.a40to59, pop16),
    idosos60mais: razao(idade?.bands?.a60plus, pop16),
  };
}

function registrosDoTerritorio(ibgeCode: string, sources: Fontes) {
  return {
    socioeconomico: sources.socioeconomic?.municipalities?.[ibgeCode],
    idade: sources.ageStructure?.municipalities?.[ibgeCode] ?? null,
    alfa: sources.literacy?.municipalities?.[ibgeCode] ?? null,
    eleitoral: sources.electorate?.municipalities?.[ibgeCode] ?? null,
  };
}

function featuresDoTerritorio(ibgeCode: string, sources: Fontes): TerritoryFeatures {
  const { socioeconomico, idade, alfa, eleitoral } = registrosDoTerritorio(ibgeCode, sources);
  return {
    ibgeCode,
    nome: eleitoral?.name ?? socioeconomico?.name ?? "",
    valores: {
      ...doSnapshotSocioeconomico(socioeconomico?.values ?? null),
      alfabetizacao: alfa?.literacyRate ?? null,
      ...daEstruturaEtaria(idade),
      eleitoradoSobrePop: razao(eleitoral?.electorate, idade?.populationTotal),
      biometria: razao(eleitoral?.biometrics, eleitoral?.electorate),
    },
  };
}

export function buildFeatureMatrix(sources: {
  socioeconomic: SocioeconomicDataset | null;
  ageStructure: AgeStructureDataset | null;
  literacy: LiteracyDataset | null;
  electorate: ElectorateDataset | null;
}): FeatureMatrix {
  const codigos = new Set<string>();
  for (const municipio of Object.keys(sources.electorate?.municipalities ?? {})) {
    codigos.add(municipio);
  }
  for (const municipio of Object.keys(sources.socioeconomic?.municipalities ?? {})) {
    codigos.add(municipio);
  }

  const territorios: TerritoryFeatures[] = [...codigos]
    .sort()
    .map((ibgeCode) => featuresDoTerritorio(ibgeCode, sources));

  const intervalos: FeatureMatrix["intervalos"] = {};
  const cobertura: FeatureMatrix["cobertura"] = {};

  for (const definicao of FEATURES) {
    const valores = territorios
      .map((territorio) => territorio.valores[definicao.id])
      .filter((valor): valor is number => valor !== null && Number.isFinite(valor));

    cobertura[definicao.id] = valores.length;
    intervalos[definicao.id] =
      valores.length > 0
        ? { min: Math.min(...valores), max: Math.max(...valores) }
        : null;
  }

  return { definicoes: FEATURES, territorios, intervalos, cobertura };
}

export function gowerDistance(
  a: TerritoryFeatures,
  b: TerritoryFeatures,
  matriz: FeatureMatrix,
): { distancia: number | null; detalhes: SimilarityDetail[]; ausentes: number } {
  let somaPesos = 0;
  let somaPonderada = 0;
  let ausentes = 0;
  const detalhes: SimilarityDetail[] = [];

  for (const definicao of matriz.definicoes) {
    const valorA = a.valores[definicao.id] ?? null;
    const valorB = b.valores[definicao.id] ?? null;
    const intervalo = matriz.intervalos[definicao.id];

    if (valorA === null || valorB === null || !intervalo) {
      ausentes += 1;
      continue;
    }

    const amplitude = intervalo.max - intervalo.min;
    if (amplitude <= 0) {
      ausentes += 1;
      continue;
    }

    const distancia = Math.min(1, Math.abs(valorA - valorB) / amplitude);
    somaPesos += definicao.peso;
    somaPonderada += definicao.peso * distancia;
    detalhes.push({
      featureId: definicao.id,
      label: definicao.label,
      distancia,
      valorA,
      valorB,
    });
  }

  return {
    distancia: somaPesos > 0 ? somaPonderada / somaPesos : null,
    detalhes,
    ausentes,
  };
}

export function findSimilarTerritories(
  ancoraIbge: string,
  matriz: FeatureMatrix,
  opcoes: { minimoDeFeatures?: number; limite?: number } = {},
): SimilarityResult[] {
  const minimo = opcoes.minimoDeFeatures ?? 6;
  const ancora = matriz.territorios.find((t) => t.ibgeCode === ancoraIbge);
  if (!ancora) return [];

  const resultados: SimilarityResult[] = [];

  for (const candidato of matriz.territorios) {
    if (candidato.ibgeCode === ancoraIbge) continue;

    const { distancia, detalhes, ausentes } = gowerDistance(ancora, candidato, matriz);
    if (distancia === null || detalhes.length < minimo) continue;

    const ordenados = [...detalhes].sort((x, y) => x.distancia - y.distancia);
    resultados.push({
      ibgeCode: candidato.ibgeCode,
      nome: candidato.nome,
      similaridade: (1 - distancia) * 100,
      featuresComparadas: detalhes.length,
      featuresAusentes: ausentes,
      aproximam: ordenados.slice(0, 3),
      afastam: ordenados.slice(-3).reverse(),
    });
  }

  return resultados
    .sort(
      (x, y) =>
        y.similaridade - x.similaridade ||
        y.featuresComparadas - x.featuresComparadas ||
        x.nome.localeCompare(y.nome, "pt-BR"),
    )
    .slice(0, opcoes.limite ?? resultados.length);
}

const indicesDaMatriz = new WeakMap<TerritoryFeatures[], Map<string, TerritoryFeatures>>();

export function territorioDaMatriz(matriz: FeatureMatrix, ibgeCode: string) {
  let indice = indicesDaMatriz.get(matriz.territorios);
  if (!indice) {
    indice = new Map();
    for (const territorio of matriz.territorios) {
      if (!indice.has(territorio.ibgeCode)) indice.set(territorio.ibgeCode, territorio);
    }
    indicesDaMatriz.set(matriz.territorios, indice);
  }
  return indice.get(ibgeCode);
}

export function similarityToAnchors(
  ibgeCode: string,
  ancoras: string[],
  matriz: FeatureMatrix,
  opcoes: { minimoDeFeatures?: number } = {},
): { similaridade: number | null; comparacoes: number } {
  const alvo = territorioDaMatriz(matriz, ibgeCode);
  if (!alvo) return { similaridade: null, comparacoes: 0 };

  const minimo = opcoes.minimoDeFeatures ?? 6;
  const valores: number[] = [];

  for (const ancoraIbge of ancoras) {
    if (ancoraIbge === ibgeCode) continue;
    const ancora = territorioDaMatriz(matriz, ancoraIbge);
    if (!ancora) continue;
    const { distancia, detalhes } = gowerDistance(alvo, ancora, matriz);
    if (distancia === null || detalhes.length < minimo) continue;
    valores.push((1 - distancia) * 100);
  }

  if (valores.length === 0) return { similaridade: null, comparacoes: 0 };
  return {
    similaridade: valores.reduce((soma, v) => soma + v, 0) / valores.length,
    comparacoes: valores.length,
  };
}

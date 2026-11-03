/**
 * O GATE: se não validar, não sobe. Clusterização e regressão podem NÃO funcionar com
 * os municípios de um estado e variáveis correlacionadas, e falham com aparência normal
 * (k-means sempre devolve k grupos, Elastic Net sempre devolve coeficientes); por isso o
 * critério é fixado ANTES de ver o resultado. Reprovado, a aba segue com os tipos por
 * regra, sem estimação: perder os perfis é perder um componente, inventá-los custaria o
 * módulo inteiro. Reprovar um (clusterização ou modelo) não derruba o outro.
 * Limiares (CRITERIOS): silhouette ≥ 0,35 (abaixo, a literatura trata a estrutura como
 * fraca demais; seria dar nome a ruído) e acima do modelo nulo com margem (silhouette
 * absoluto sozinho aprova ruído; "grupos compactos" não é "existem grupos"); cluster com
 * ≥ 10 territórios E 5% do total (três municípios são coincidência com rótulo); R² fora
 * da amostra ≥ 0,20 (abaixo, a lacuna é erro do modelo); 60 observações (5 dobras úteis).
 * Sem os pontos, ou sem validação, reprova em vez de assumir. A distância entre R²
 * dentro e fora da amostra é diagnóstico de sobreajuste, sempre aprovado, não critério.
 */
import { silhouetteDeReferencia, type ClusterPoint, type ClusterResult } from "./clustering.ts";
import type { CrossValidationResult } from "./expectedPerformance";

export type GateCriteria = {
  minimoDeObservacoes: number;
  silhouetteMinimo: number;
  clusterMinimoAbsoluto: number;
  clusterMinimoRelativo: number;
  r2Minimo: number;
  margemSobreReferencia: number;
};

export const CRITERIOS: GateCriteria = {
  minimoDeObservacoes: 60,
  silhouetteMinimo: 0.35,
  clusterMinimoAbsoluto: 10,
  clusterMinimoRelativo: 0.05,
  r2Minimo: 0.2,
  margemSobreReferencia: 0.1,
};

export type GateCheck = {
  nome: string;
  aprovado: boolean;
  medido: string;
  exigido: string;
  significado: string;
};

export type GateDecision = {
  aprovado: boolean;
  clusterizacaoAprovada: boolean;
  modeloAprovado: boolean;
  verificacoes: GateCheck[];
  resumo: string;
};

function formatar(valor: number, casas = 2): string {
  return valor.toFixed(casas).replace(".", ",");
}

function verificacaoDeObservacoes(totalDeObservacoes: number, criterios: GateCriteria): GateCheck {
  return {
    nome: "Observações suficientes",
    aprovado: totalDeObservacoes >= criterios.minimoDeObservacoes,
    medido: `${totalDeObservacoes} territórios`,
    exigido: `≥ ${criterios.minimoDeObservacoes}`,
    significado:
      "Com poucos territórios, qualquer agrupamento reflete acaso amostral " +
      "mais do que estrutura no dado.",
  };
}

function verificacaoDoModeloNulo(
  melhor: ClusterResult,
  criterios: GateCriteria,
  pontos: ClusterPoint[] | undefined,
): GateCheck {
  if (pontos && pontos.length > melhor.k) {
    const referencia = silhouetteDeReferencia(pontos, melhor.k);
    const folga = melhor.silhouette - referencia.media;
    return {
      nome: "Silhouette acima do modelo nulo",
      aprovado: folga >= criterios.margemSobreReferencia,
      medido: `${formatar(folga)} de folga (real ${formatar(melhor.silhouette)}, ` +
        `dado sem estrutura ${formatar(referencia.media)})`,
      exigido: `≥ ${formatar(criterios.margemSobreReferencia)}`,
      significado:
        "Dado uniforme, sem grupo nenhum, também produz silhouette alto — " +
        "qualquer partição de uma nuvem é compacta. Só há estrutura real se o " +
        "dado observado bate o sorteio aleatório com folga.",
    };
  }
  return {
    nome: "Silhouette acima do modelo nulo",
    aprovado: false,
    medido: "não medido",
    exigido: `≥ ${formatar(criterios.margemSobreReferencia)}`,
    significado:
      "Sem os pontos do agrupamento não é possível comparar com dado sem " +
      "estrutura, e o silhouette absoluto sozinho aprovaria ruído.",
  };
}

function verificacaoDoMenorGrupo(
  melhor: ClusterResult,
  totalDeObservacoes: number,
  criterios: GateCriteria,
): GateCheck {
  const minimoRelativo = Math.ceil(
    totalDeObservacoes * criterios.clusterMinimoRelativo,
  );
  const exigidoPorCluster = Math.max(criterios.clusterMinimoAbsoluto, minimoRelativo);
  const menorCluster = Math.min(...melhor.tamanhos);
  return {
    nome: "Tamanho do menor grupo",
    aprovado: menorCluster >= exigidoPorCluster,
    medido: `${menorCluster} territórios`,
    exigido: `≥ ${exigidoPorCluster}`,
    significado:
      "Grupo minúsculo não é um perfil: é um punhado de casos atípicos com " +
      "rótulo, e generalizar a partir dele produz recomendação errada.",
  };
}

export function avaliarClusterizacao(
  melhor: ClusterResult | null,
  totalDeObservacoes: number,
  criterios: GateCriteria = CRITERIOS,
  pontos?: ClusterPoint[],
): GateCheck[] {
  const observacoes = verificacaoDeObservacoes(totalDeObservacoes, criterios);
  if (!melhor) {
    return [
      observacoes,
      {
        nome: "Clusterização executável",
        aprovado: false,
        medido: "não executada",
        exigido: "ao menos um k testável",
        significado: "Não há observações suficientes para testar nenhum valor de k.",
      },
    ];
  }
  return [
    observacoes,
    {
      nome: "Silhouette médio",
      aprovado: melhor.silhouette >= criterios.silhouetteMinimo,
      medido: formatar(melhor.silhouette),
      exigido: `≥ ${formatar(criterios.silhouetteMinimo)}`,
      significado:
        "Silhouette baixo significa que os grupos se sobrepõem: os territórios " +
        "de um 'perfil' não são mais parecidos entre si do que com os de fora.",
    },
    verificacaoDoModeloNulo(melhor, criterios, pontos),
    verificacaoDoMenorGrupo(melhor, totalDeObservacoes, criterios),
  ];
}

export function avaliarModelo(
  validacao: CrossValidationResult | null,
  criterios: GateCriteria = CRITERIOS,
): GateCheck[] {
  if (!validacao) {
    return [
      {
        nome: "Validação cruzada executável",
        aprovado: false,
        medido: "não executada",
        exigido: "observações suficientes para 5 dobras",
        significado:
          "Sem validação fora da amostra não há como saber se o modelo " +
          "aprendeu algo ou decorou o próprio conjunto de treino.",
      },
    ];
  }

  const verificacoes: GateCheck[] = [
    {
      nome: "R² fora da amostra",
      aprovado: validacao.r2ForaDaAmostra >= criterios.r2Minimo,
      medido: formatar(validacao.r2ForaDaAmostra),
      exigido: `≥ ${formatar(criterios.r2Minimo)}`,
      significado:
        "Abaixo do limiar, a diferença entre estimado e observado é " +
        "principalmente erro do modelo — a 'lacuna' apontaria ruído de " +
        "previsão como oportunidade.",
    },
  ];

  const distancia = validacao.r2DentroDaAmostra - validacao.r2ForaDaAmostra;
  verificacoes.push({
    nome: "Distância dentro/fora da amostra",
    aprovado: true,
    medido: formatar(distancia),
    exigido: "diagnóstico, não critério",
    significado:
      distancia > 0.3
        ? "Diferença grande: o modelo se ajusta bem ao treino e mal ao teste. " +
          "Sinal de sobreajuste — leia os coeficientes com reserva."
        : "Ajuste dentro e fora da amostra são compatíveis.",
  });

  return verificacoes;
}

// oxlint-disable-next-line max-params -- API pública posicional, chamada assim pelos testes do gate.
export function decidir(
  melhorCluster: ClusterResult | null,
  totalDeObservacoes: number,
  validacao: CrossValidationResult | null,
  criterios: GateCriteria = CRITERIOS,
  pontos?: ClusterPoint[],
): GateDecision {
  const deCluster = avaliarClusterizacao(
    melhorCluster,
    totalDeObservacoes,
    criterios,
    pontos,
  );
  const deModelo = avaliarModelo(validacao, criterios);

  const clusterizacaoAprovada = deCluster.every((v) => v.aprovado);
  const modeloAprovado = deModelo.every((v) => v.aprovado);

  const verificacoes = [...deCluster, ...deModelo];
  const reprovadas = verificacoes.filter((v) => !v.aprovado);

  let resumo: string;
  if (clusterizacaoAprovada && modeloAprovado) {
    resumo =
      "Clusterização e modelo passaram nos critérios definidos antes da " +
      "execução. Perfis e lacuna estimada estão disponíveis.";
  } else if (reprovadas.length === verificacoes.length) {
    resumo =
      "Nenhum critério foi atendido. A aba segue com a classificação por " +
      "regra, que não depende de estimação.";
  } else {
    resumo =
      `${reprovadas.length} de ${verificacoes.length} critérios não foram ` +
      "atendidos: " +
      reprovadas.map((v) => `${v.nome} (${v.medido}, exigido ${v.exigido})`).join("; ") +
      ". Os componentes reprovados não são exibidos; a classificação por " +
      "regra continua valendo.";
  }

  return {
    aprovado: clusterizacaoAprovada && modeloAprovado,
    clusterizacaoAprovada,
    modeloAprovado,
    verificacoes,
    resumo,
  };
}

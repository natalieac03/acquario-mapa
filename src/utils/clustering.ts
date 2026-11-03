/**
 * K-means determinístico e silhouette. Este módulo NÃO decide se a clusterização vale:
 * calcula e reporta; quem julga é `opportunityGate.ts` (o motor não julga a si mesmo).
 * - Determinismo é requisito: mesmos dados, mesmo resultado, ou o mapa muda de perfil a
 *   cada recarga. RNG semeado (mulberry32) e k-means++ com essa semente; nunca
 *   Math.random(). Converge pela estabilidade das atribuições; grupo vazio mantém o
 *   centróide anterior e, sem ponto novo para espalhar, a semente reusa um ponto.
 * - Pontos entram padronizados (z-score) e sem ausentes; coluna constante ganha desvio 1
 *   e fica em zero, sem pesar em distância nenhuma.
 * - Silhouette s = (b - a) / max(a, b); ponto sozinho no cluster vale 0, não 1.
 * - testarValoresDeK devolve TODOS os k (2 a 5), do melhor ao pior: o gate precisa ver os
 *   rejeitados, ou o "melhor" esconderia que era ruim.
 * - silhouetteDeReferencia: silhouette de dado SEM ESTRUTURA (uniforme no intervalo de
 *   cada dimensão, lógica do gap statistic); o real precisa bater esse patamar com folga.
 */
export type ClusterPoint = {
  id: string;
  valores: number[];
};

export type ClusterAssignment = {
  id: string;
  cluster: number;
  silhouette: number;
};

export type ClusterResult = {
  k: number;
  atribuicoes: ClusterAssignment[];
  centroides: number[][];
  silhouette: number;
  tamanhos: number[];
  iteracoes: number;
};

function criarRng(semente: number): () => number {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distanciaQuadrada(a: number[], b: number[]): number {
  let soma = 0;
  for (let i = 0; i < a.length; i += 1) {
    const diferenca = a[i] - b[i];
    soma += diferenca * diferenca;
  }
  return soma;
}

function distancia(a: number[], b: number[]): number {
  return Math.sqrt(distanciaQuadrada(a, b));
}

function inicializar(pontos: ClusterPoint[], k: number, rng: () => number): number[][] {
  const centroides: number[][] = [];
  const primeiro = Math.floor(rng() * pontos.length);
  centroides.push([...pontos[primeiro].valores]);

  while (centroides.length < k) {
    const distancias = pontos.map((ponto) =>
      Math.min(...centroides.map((centro) => distanciaQuadrada(ponto.valores, centro))),
    );
    const total = distancias.reduce((soma, d) => soma + d, 0);
    if (total <= 0) {
      centroides.push([...pontos[Math.floor(rng() * pontos.length)].valores]);
      continue;
    }
    let alvo = rng() * total;
    let escolhido = 0;
    for (let i = 0; i < distancias.length; i += 1) {
      alvo -= distancias[i];
      if (alvo <= 0) {
        escolhido = i;
        break;
      }
    }
    centroides.push([...pontos[escolhido].valores]);
  }

  return centroides;
}

export function silhouetteScores(
  pontos: ClusterPoint[],
  atribuicoes: number[],
  k: number,
): number[] {
  const porCluster: number[][] = Array.from({ length: k }, () => []);
  atribuicoes.forEach((cluster, indice) => porCluster[cluster].push(indice));

  return pontos.map((ponto, indice) => {
    const meu = atribuicoes[indice];
    const irmaos = porCluster[meu].filter((outro) => outro !== indice);
    if (irmaos.length === 0) return 0;

    const a =
      irmaos.reduce((soma, outro) => soma + distancia(ponto.valores, pontos[outro].valores), 0) /
      irmaos.length;

    let b = Infinity;
    for (let cluster = 0; cluster < k; cluster += 1) {
      if (cluster === meu || porCluster[cluster].length === 0) continue;
      const media =
        porCluster[cluster].reduce(
          (soma, outro) => soma + distancia(ponto.valores, pontos[outro].valores),
          0,
        ) / porCluster[cluster].length;
      b = Math.min(b, media);
    }
    if (!Number.isFinite(b)) return 0;

    const maior = Math.max(a, b);
    return maior > 0 ? (b - a) / maior : 0;
  });
}

function atribuir(pontos: ClusterPoint[], centroides: number[][], atribuicoes: number[], k: number) {
  let mudou = false;
  for (let i = 0; i < pontos.length; i += 1) {
    let melhor = 0;
    let melhorDistancia = Infinity;
    for (let cluster = 0; cluster < k; cluster += 1) {
      const d = distanciaQuadrada(pontos[i].valores, centroides[cluster]);
      if (d < melhorDistancia) {
        melhorDistancia = d;
        melhor = cluster;
      }
    }
    if (atribuicoes[i] !== melhor) {
      atribuicoes[i] = melhor;
      mudou = true;
    }
  }
  return mudou;
}

function recalcularCentroides(
  pontos: ClusterPoint[],
  atribuicoes: number[],
  centroides: number[][],
  k: number,
) {
  const somas: number[][] = Array.from({ length: k }, () =>
    new Array(pontos[0]?.valores.length ?? 0).fill(0),
  );
  const contagens = new Array(k).fill(0);
  atribuicoes.forEach((cluster, indice) => {
    contagens[cluster] += 1;
    pontos[indice].valores.forEach((valor, dimensao) => {
      somas[cluster][dimensao] += valor;
    });
  });
  return centroides.map((centro, cluster) =>
    contagens[cluster] > 0
      ? somas[cluster].map((soma) => soma / contagens[cluster])
      : centro,
  );
}

export function kmeans(
  pontos: ClusterPoint[],
  k: number,
  opcoes: { semente?: number; maxIteracoes?: number } = {},
): ClusterResult {
  const semente = opcoes.semente ?? 42;
  const maxIteracoes = opcoes.maxIteracoes ?? 100;
  const rng = criarRng(semente);

  let centroides = inicializar(pontos, k, rng);
  const atribuicoes = new Array(pontos.length).fill(0);
  let iteracoes = 0;

  for (; iteracoes < maxIteracoes; iteracoes += 1) {
    const mudou = atribuir(pontos, centroides, atribuicoes, k);
    centroides = recalcularCentroides(pontos, atribuicoes, centroides, k);
    if (!mudou) break;
  }

  const silhouettes = silhouetteScores(pontos, atribuicoes, k);
  const tamanhos = new Array(k).fill(0);
  atribuicoes.forEach((cluster) => {
    tamanhos[cluster] += 1;
  });

  return {
    k,
    atribuicoes: pontos.map((ponto, indice) => ({
      id: ponto.id,
      cluster: atribuicoes[indice],
      silhouette: silhouettes[indice],
    })),
    centroides,
    silhouette:
      silhouettes.length > 0
        ? silhouettes.reduce((soma, s) => soma + s, 0) / silhouettes.length
        : 0,
    tamanhos,
    iteracoes,
  };
}

export function testarValoresDeK(
  pontos: ClusterPoint[],
  opcoes: { kMinimo?: number; kMaximo?: number; semente?: number } = {},
): ClusterResult[] {
  const kMinimo = opcoes.kMinimo ?? 2;
  const kMaximo = opcoes.kMaximo ?? 5;
  const resultados: ClusterResult[] = [];

  for (let k = kMinimo; k <= kMaximo; k += 1) {
    if (pontos.length <= k) break;
    resultados.push(kmeans(pontos, k, { semente: opcoes.semente }));
  }

  return resultados.sort((a, b) => b.silhouette - a.silhouette || a.k - b.k);
}

export function silhouetteDeReferencia(
  pontos: ClusterPoint[],
  k: number,
  opcoes: { amostras?: number; semente?: number } = {},
): { media: number; desvio: number; amostras: number } {
  const amostras = opcoes.amostras ?? 5;
  const semente = opcoes.semente ?? 42;
  const dimensoes = pontos[0]?.valores.length ?? 0;
  if (dimensoes === 0 || pontos.length <= k) {
    return { media: 0, desvio: 0, amostras: 0 };
  }

  const minimos = new Array(dimensoes).fill(Infinity);
  const maximos = new Array(dimensoes).fill(-Infinity);
  for (const ponto of pontos) {
    ponto.valores.forEach((valor, dimensao) => {
      minimos[dimensao] = Math.min(minimos[dimensao], valor);
      maximos[dimensao] = Math.max(maximos[dimensao], valor);
    });
  }

  const valores: number[] = [];
  for (let amostra = 0; amostra < amostras; amostra += 1) {
    const rng = criarRng(semente + amostra * 1013);
    const sinteticos: ClusterPoint[] = pontos.map((_, indice) => ({
      id: `ref-${indice}`,
      valores: minimos.map(
        (minimo, dimensao) => minimo + rng() * (maximos[dimensao] - minimo),
      ),
    }));
    valores.push(kmeans(sinteticos, k, { semente: semente + amostra }).silhouette);
  }

  const media = valores.reduce((soma, v) => soma + v, 0) / valores.length;
  const variancia =
    valores.reduce((soma, v) => soma + (v - media) ** 2, 0) /
    Math.max(1, valores.length - 1);

  return { media, desvio: Math.sqrt(variancia), amostras: valores.length };
}

export function padronizar(
  linhas: number[][],
): { padronizadas: number[][]; medias: number[]; desvios: number[] } {
  const colunas = linhas[0]?.length ?? 0;
  const medias = new Array(colunas).fill(0);
  const desvios = new Array(colunas).fill(1);

  for (let coluna = 0; coluna < colunas; coluna += 1) {
    const valores = linhas.map((linha) => linha[coluna]);
    const media = valores.reduce((soma, v) => soma + v, 0) / valores.length;
    const variancia =
      valores.reduce((soma, v) => soma + (v - media) ** 2, 0) / Math.max(1, valores.length - 1);
    medias[coluna] = media;
    desvios[coluna] = variancia > 0 ? Math.sqrt(variancia) : 1;
  }

  return {
    padronizadas: linhas.map((linha) =>
      linha.map((valor, coluna) => (valor - medias[coluna]) / desvios[coluna]),
    ),
    medias,
    desvios,
  };
}

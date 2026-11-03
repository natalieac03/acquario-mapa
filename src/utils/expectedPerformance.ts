/**
 * Desempenho esperado: Elastic Net (coordinate descent, peso = votos válidos) com
 * validação cruzada. LACUNA é "resultado abaixo do observado em territórios
 * estatisticamente semelhantes", nunca "votos garantidos"; truncada em zero (acima do
 * estimado é outro fenômeno, força pessoal, com tipo próprio).
 * - Elastic Net (alpha 0 = Ridge, 1 = Lasso), não árvore: INTERPRETÁVEL (explainModel).
 * - Alvo em logit da taxa (0,1): o linear não sai do intervalo e os efeitos ficam
 *   multiplicativos. A previsão volta por sigmoide presa ao intervalo ABERTO (1 seria
 *   "todos os válidos", 0 dividiria por zero).
 * - Imputação (média, ausente = null) e padronização com ESTATÍSTICAS DO TREINO de cada
 *   dobra, aplicadas ao teste: vazamento inflaria o R² e deixaria o gate cego.
 * - Dobras determinísticas (fatias por índice após ordenar por id): mesmo dado, mesmo R².
 *   O R² que decide é o fora da amostra, nunca o do modelo final treinado em tudo, e R²
 *   negativo é legítimo (prevê pior que a média): nunca truncado, é o sinal do gate.
 */
export type ModelObservation = {
  id: string;
  features: (number | null)[];
  taxa: number;
  peso: number;
};

export type ElasticNetConfig = {
  lambda: number;
  alpha: number;
  maxIteracoes: number;
  tolerancia: number;
};

export const CONFIG_PADRAO: ElasticNetConfig = {
  lambda: 0.05,
  alpha: 0.5,
  maxIteracoes: 500,
  tolerancia: 1e-6,
};

export type ModelFit = {
  intercepto: number;
  coeficientes: number[];
  featureIds: string[];
  medias: number[];
  desvios: number[];
};

export type CrossValidationResult = {
  r2ForaDaAmostra: number;
  r2DentroDaAmostra: number;
  dobras: number;
  observacoes: number;
  modelo: ModelFit;
};

const EPSILON = 1e-6;

function logit(p: number): number {
  const seguro = Math.min(1 - EPSILON, Math.max(EPSILON, p));
  return Math.log(seguro / (1 - seguro));
}

function sigmoide(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function mediaDaColuna(linhas: (number | null)[][], coluna: number): number | null {
  const valores = linhas
    .map((linha) => linha[coluna])
    .filter((v): v is number => v !== null && Number.isFinite(v));
  if (valores.length === 0) return null;
  return valores.reduce((soma, v) => soma + v, 0) / valores.length;
}

function prepararTreino(observacoes: ModelObservation[]): {
  matriz: number[][];
  medias: number[];
  desvios: number[];
} {
  const colunas = observacoes[0]?.features.length ?? 0;
  const brutas = observacoes.map((o) => o.features);

  const medias = new Array(colunas).fill(0);
  for (let coluna = 0; coluna < colunas; coluna += 1) {
    medias[coluna] = mediaDaColuna(brutas, coluna) ?? 0;
  }

  const imputadas = brutas.map((linha) =>
    linha.map((valor, coluna) =>
      valor !== null && Number.isFinite(valor) ? valor : medias[coluna],
    ),
  );

  const desvios = new Array(colunas).fill(1);
  for (let coluna = 0; coluna < colunas; coluna += 1) {
    const valores = imputadas.map((linha) => linha[coluna]);
    const media = medias[coluna];
    const variancia =
      valores.reduce((soma, v) => soma + (v - media) ** 2, 0) /
      Math.max(1, valores.length - 1);
    desvios[coluna] = variancia > 0 ? Math.sqrt(variancia) : 1;
  }

  return {
    matriz: imputadas.map((linha) =>
      linha.map((valor, coluna) => (valor - medias[coluna]) / desvios[coluna]),
    ),
    medias,
    desvios,
  };
}

function aplicarTransformacao(
  observacoes: ModelObservation[],
  medias: number[],
  desvios: number[],
): number[][] {
  return observacoes.map((o) =>
    o.features.map((valor, coluna) => {
      const bruto = valor !== null && Number.isFinite(valor) ? valor : medias[coluna];
      return (bruto - medias[coluna]) / desvios[coluna];
    }),
  );
}

function softThreshold(valor: number, limiar: number): number {
  if (valor > limiar) return valor - limiar;
  if (valor < -limiar) return valor + limiar;
  return 0;
}

export function fitElasticNet(
  matriz: number[][],
  alvo: number[],
  pesos: number[],
  config: ElasticNetConfig = CONFIG_PADRAO,
): { intercepto: number; coeficientes: number[] } {
  const n = matriz.length;
  const p = matriz[0]?.length ?? 0;
  const coeficientes = new Array(p).fill(0);

  const somaPesos = pesos.reduce((soma, w) => soma + w, 0) || 1;
  let intercepto = alvo.reduce((soma, y, i) => soma + y * pesos[i], 0) / somaPesos;

  const residuos = alvo.map((y) => y - intercepto);

  for (let iteracao = 0; iteracao < config.maxIteracoes; iteracao += 1) {
    let maiorMudanca = 0;

    for (let j = 0; j < p; j += 1) {
      let numerador = 0;
      let denominador = 0;
      for (let i = 0; i < n; i += 1) {
        const xij = matriz[i][j];
        const parcial = residuos[i] + coeficientes[j] * xij;
        numerador += pesos[i] * xij * parcial;
        denominador += pesos[i] * xij * xij;
      }
      numerador /= somaPesos;
      denominador /= somaPesos;

      const novo =
        denominador + config.lambda * (1 - config.alpha) > 0
          ? softThreshold(numerador, config.lambda * config.alpha) /
            (denominador + config.lambda * (1 - config.alpha))
          : 0;

      const mudanca = Math.abs(novo - coeficientes[j]);
      if (mudanca > 0) {
        for (let i = 0; i < n; i += 1) {
          residuos[i] -= (novo - coeficientes[j]) * matriz[i][j];
        }
        coeficientes[j] = novo;
        maiorMudanca = Math.max(maiorMudanca, mudanca);
      }
    }

    const ajuste = residuos.reduce((soma, r, i) => soma + r * pesos[i], 0) / somaPesos;
    intercepto += ajuste;
    for (let i = 0; i < n; i += 1) residuos[i] -= ajuste;

    if (maiorMudanca < config.tolerancia) break;
  }

  return { intercepto, coeficientes };
}

function calcularR2(observado: number[], previsto: number[], pesos: number[]): number {
  const somaPesos = pesos.reduce((soma, w) => soma + w, 0) || 1;
  const media = observado.reduce((soma, y, i) => soma + y * pesos[i], 0) / somaPesos;
  let sqr = 0;
  let sqt = 0;
  for (let i = 0; i < observado.length; i += 1) {
    sqr += pesos[i] * (observado[i] - previsto[i]) ** 2;
    sqt += pesos[i] * (observado[i] - media) ** 2;
  }
  return sqt > 0 ? 1 - sqr / sqt : 0;
}

type ForaDaAmostra = { observadosFora: number[]; previstosFora: number[]; pesosFora: number[] };

function avaliarDobra(
  validas: ModelObservation[],
  { dobra, dobras, config }: { dobra: number; dobras: number; config: ElasticNetConfig },
  saida: ForaDaAmostra,
) {
  const treino: ModelObservation[] = [];
  const teste: ModelObservation[] = [];
  validas.forEach((o, indice) => {
    if (indice % dobras === dobra) teste.push(o);
    else treino.push(o);
  });
  if (treino.length === 0 || teste.length === 0) return;

  const { matriz, medias, desvios } = prepararTreino(treino);
  const alvoTreino = treino.map((o) => logit(o.taxa));
  const pesosTreino = treino.map((o) => o.peso);
  const { intercepto, coeficientes } = fitElasticNet(
    matriz,
    alvoTreino,
    pesosTreino,
    config,
  );

  const matrizTeste = aplicarTransformacao(teste, medias, desvios);
  matrizTeste.forEach((linha, i) => {
    const previsto =
      intercepto + linha.reduce((soma, x, j) => soma + x * coeficientes[j], 0);
    saida.observadosFora.push(logit(teste[i].taxa));
    saida.previstosFora.push(previsto);
    saida.pesosFora.push(teste[i].peso);
  });
}

export function crossValidate(
  observacoes: ModelObservation[],
  featureIds: string[],
  opcoes: { dobras?: number; config?: ElasticNetConfig } = {},
): CrossValidationResult | null {
  const dobras = opcoes.dobras ?? 5;
  const config = opcoes.config ?? CONFIG_PADRAO;

  const validas = observacoes
    .filter((o) => Number.isFinite(o.taxa) && o.taxa > 0 && o.taxa < 1 && o.peso > 0)
    .sort((a, b) => a.id.localeCompare(b.id));

  if (validas.length < dobras * 2) return null;

  const alvoCompleto = validas.map((o) => logit(o.taxa));
  const pesosCompletos = validas.map((o) => o.peso);

  const observadosFora: number[] = [];
  const previstosFora: number[] = [];
  const pesosFora: number[] = [];

  for (let dobra = 0; dobra < dobras; dobra += 1) {
    avaliarDobra(validas, { dobra, dobras, config }, { observadosFora, previstosFora, pesosFora });
  }

  if (observadosFora.length === 0) return null;

  const { matriz, medias, desvios } = prepararTreino(validas);
  const { intercepto, coeficientes } = fitElasticNet(
    matriz,
    alvoCompleto,
    pesosCompletos,
    config,
  );
  const previstosDentro = matriz.map(
    (linha) => intercepto + linha.reduce((soma, x, j) => soma + x * coeficientes[j], 0),
  );

  return {
    r2ForaDaAmostra: calcularR2(observadosFora, previstosFora, pesosFora),
    r2DentroDaAmostra: calcularR2(alvoCompleto, previstosDentro, pesosCompletos),
    dobras,
    observacoes: validas.length,
    modelo: { intercepto, coeficientes, featureIds, medias, desvios },
  };
}

export function predictRate(modelo: ModelFit, features: (number | null)[]): number {
  const linha = features.map((valor, coluna) => {
    const bruto =
      valor !== null && Number.isFinite(valor) ? valor : modelo.medias[coluna];
    return (bruto - modelo.medias[coluna]) / modelo.desvios[coluna];
  });
  const logitPrevisto =
    modelo.intercepto +
    linha.reduce((soma, x, j) => soma + x * modelo.coeficientes[j], 0);
  return Math.min(1 - EPSILON, Math.max(EPSILON, sigmoide(logitPrevisto)));
}

export function performanceGap(estimado: number, observado: number): number {
  return Math.max(0, estimado - observado);
}

export function explainModel(
  modelo: ModelFit,
): { featureId: string; coeficiente: number; direcao: "positiva" | "negativa" }[] {
  return modelo.featureIds
    .map((featureId, indice) => ({
      featureId,
      coeficiente: modelo.coeficientes[indice],
      direcao: (modelo.coeficientes[indice] >= 0 ? "positiva" : "negativa") as
        | "positiva"
        | "negativa",
    }))
    .filter((item) => Math.abs(item.coeficiente) > 1e-8)
    .sort((a, b) => Math.abs(b.coeficiente) - Math.abs(a.coeficiente));
}

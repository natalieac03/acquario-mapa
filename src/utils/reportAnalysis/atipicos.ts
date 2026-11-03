/**
 * Municípios atípicos: os que se afastam da reta de tendência do conjunto.
 * CRITÉRIO: resíduo padronizado com módulo acima de 2. A reta é a de mínimos quadrados do
 * percentual dos válidos sobre o eixo do indicador (log10 quando o indicador pede escala
 * log); o resíduo, em pontos percentuais, é a distância vertical até ela, e o padronizado
 * o divide pelo desvio dos resíduos, com denominador n-2 (dois parâmetros da reta saem
 * dos dados). Sob dispersão aproximadamente normal, cerca de 5% dos municípios ficam além
 * do corte. "Atípico" é só afastamento da tendência do conjunto, nunca anomalia de
 * apuração; o rótulo "acima/abaixo da tendência" é descritivo, sem juízo.
 * Sem variação no eixo a reta não existe (divisão por zero) e sem a amostra mínima
 * (PEARSON_MIN_N) não há tendência de que se afastar: nos dois casos a lista sai vazia.
 * A lista tem teto.
 */
import { PEARSON_MIN_N } from "../candidateStats/index.ts";
import { media } from "./estatistica.ts";
import type { Par } from "./indicador.ts";

export type OutlierMunicipality = {
  ibgeCode: string;
  nome: string;
  valorIndicador: number;
  percentualValidos: number;
  esperado: number;
  residuo: number;
  residuoPadronizado: number;
  sentido: "acima da tendência" | "abaixo da tendência";
  votos: number;
};

export type OutlierAnalysis = {
  criterio: string;
  limite: number;
  desvioResidual: number | null;
  municipios: OutlierMunicipality[];
};

const LIMITE_RESIDUO_PADRONIZADO = 2;

const MAX_ATIPICOS = 10;

const CRITERIO_ATIPICOS =
  "Município atípico é o que se afasta da reta de tendência (mínimos " +
  "quadrados do percentual dos válidos sobre o eixo do indicador) em mais de " +
  `${LIMITE_RESIDUO_PADRONIZADO} desvios padrão dos resíduos. A lista traz no ` +
  `máximo ${MAX_ATIPICOS} municípios, dos mais distantes aos menos.`;

function ajustarReta(pares: readonly Par[]) {
  const n = pares.length;
  const mediaX = media(pares.map((par) => par.eixo)) as number;
  const mediaY = media(pares.map((par) => par.y)) as number;
  let sxy = 0;
  let sxx = 0;
  for (const par of pares) {
    sxy += (par.eixo - mediaX) * (par.y - mediaY);
    sxx += (par.eixo - mediaX) ** 2;
  }
  if (sxx === 0) return null;
  const inclinacao = sxy / sxx;
  const intercepto = mediaY - inclinacao * mediaX;
  const residuos = pares.map((par) => par.y - (intercepto + inclinacao * par.eixo));
  const soma = residuos.reduce((total, residuo) => total + residuo ** 2, 0);
  const desvio = n > 2 ? Math.sqrt(soma / (n - 2)) : null;
  return { inclinacao, intercepto, residuos, desvio };
}

function listarAtipicos(
  pares: readonly Par[],
  { inclinacao, intercepto, residuos, desvio }: { inclinacao: number; intercepto: number; residuos: number[]; desvio: number },
) {
  return pares
    .map((par, indice) => {
      const residuo = residuos[indice];
      return {
        ibgeCode: par.municipio.ibgeCode,
        nome: par.municipio.nome,
        valorIndicador: par.valor,
        percentualValidos: par.y,
        esperado: intercepto + inclinacao * par.eixo,
        residuo,
        residuoPadronizado: residuo / desvio,
        sentido:
          residuo >= 0
            ? ("acima da tendência" as const)
            : ("abaixo da tendência" as const),
        votos: par.municipio.votos,
      };
    })
    .filter(
      (item) =>
        Math.abs(item.residuoPadronizado) > LIMITE_RESIDUO_PADRONIZADO,
    )
    .sort(
      (a, b) =>
        Math.abs(b.residuoPadronizado) - Math.abs(a.residuoPadronizado) ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    )
    .slice(0, MAX_ATIPICOS);
}

export function encontrarAtipicos(pares: readonly Par[]): OutlierAnalysis {
  const vazio: OutlierAnalysis = {
    criterio: CRITERIO_ATIPICOS,
    limite: LIMITE_RESIDUO_PADRONIZADO,
    desvioResidual: null,
    municipios: [],
  };
  if (pares.length < PEARSON_MIN_N) return vazio;
  const ajuste = ajustarReta(pares);
  if (!ajuste) return vazio;
  const { desvio } = ajuste;
  if (desvio === null || desvio === 0) {
    return { ...vazio, desvioResidual: desvio };
  }
  return {
    criterio: CRITERIO_ATIPICOS,
    limite: LIMITE_RESIDUO_PADRONIZADO,
    desvioResidual: desvio,
    municipios: listarAtipicos(pares, { ...ajuste, desvio }),
  };
}

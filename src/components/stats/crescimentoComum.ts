/**
 * Cores, geometria e eixo do gráfico de crescimento da visão Geral.
 *
 * - Cores das séries em ordem fixa, nunca cicladas: acima de MAX_RECORTES (a leitura
 *   embolaria) a interface recusa em vez de repetir cor. Validadas sobre a superfície
 *   clara (L 0,43–0,77, croma >= 0,1, ΔE do pior par adjacente 11,0 deutan e 18,2
 *   normal, >= 3:1); cada série é rotulada por extenso; a primeira cor é o vermelho do total.
 * - Modo "base 100": cada série é dividida pela sua PRÓPRIA primeira medição positiva, o
 *   que compara crescimento entre tamanhos díspares sem dois eixos (com dois, a inclinação
 *   dependeria da escala e a comparação seria falsa). Razão >= 8 entre a maior e a menor
 *   série no modo votos marca o gráfico como achatado, e a tela aponta o modo base 100.
 * - Rótulos de ponta próximos são empurrados até o vão mínimo, preservando a ordem vertical.
 */
import type { GrowthModel, GrowthSeries } from "../../types/candidate/index.ts";

export const CORES_SERIE = [
  "#c1121f",
  "#2a78d6",
  "#1f8a70",
  "#b45309",
  "#7c3aed",
  "#0891b2",
];

export const MAX_RECORTES = CORES_SERIE.length - 1;

export const CHART_W = 720;
export const CHART_H = 260;
export const LEFT = 54;
export const RIGHT = 132;
export const TOP = 18;
export const BOTTOM = 44;

export function valorNoEixo(
  serie: GrowthSeries,
  votos: number | null,
  modo: ModoEixo,
): number | null {
  if (votos === null) return null;
  if (modo === "votos") return votos;
  const base = serie.points.find((ponto) => (ponto.votos ?? 0) > 0)?.votos;
  if (!base) return null;
  return (votos / base) * 100;
}

export type ModoEixo = "votos" | "indice";

export function geometriaDoCrescimento(model: GrowthModel, modo: ModoEixo) {
  const valores = model.series.map((serie) =>
    serie.points.map((ponto) => valorNoEixo(serie, ponto.votos, modo)),
  );
  const maxVotos = Math.max(1, ...valores.flat().map((valor) => valor ?? 0));
  const positivos = valores
    .map((serie) => Math.max(...serie.map((valor) => valor ?? 0)))
    .filter((valor) => valor > 0);
  const achatado =
    modo === "votos" && positivos.length > 1 && Math.max(...positivos) / Math.min(...positivos) >= 8;
  const plotW = CHART_W - LEFT - RIGHT;
  const plotH = CHART_H - TOP - BOTTOM;
  const n = model.pleitos.length;
  const x = (indice: number) => LEFT + (n === 1 ? plotW / 2 : (plotW * indice) / (n - 1));
  const y = (votos: number) => TOP + plotH - (votos / maxVotos) * plotH;
  const alturasRotulo = alturasDosRotulos(model, valores, y);
  return {
    valores,
    maxVotos,
    achatado,
    plotH,
    n,
    x,
    y,
    alturaRotulo: (indice: number) => alturasRotulo.get(indice) ?? 0,
  };
}

export type GeometriaDoCrescimento = ReturnType<typeof geometriaDoCrescimento>;

function alturasDosRotulos(model: GrowthModel, valores: Array<Array<number | null>>, y: (votos: number) => number) {
  const alvos = model.series.map((serie, indice) => {
    const ultimo = [...serie.points]
      .map((_, i) => i)
      .reverse()
      .find((i) => valores[indice][i] !== null);
    return {
      indice,
      y: ultimo === undefined ? null : y(valores[indice][ultimo] as number),
    };
  });
  const ordenados = alvos
    .filter((item): item is { indice: number; y: number } => item.y !== null)
    .sort((a, b) => a.y - b.y);
  const VAO = 12;
  for (let i = 1; i < ordenados.length; i += 1) {
    const minimo = ordenados[i - 1].y + VAO;
    if (ordenados[i].y < minimo) ordenados[i].y = minimo;
  }
  return new Map(ordenados.map((item) => [item.indice, item.y]));
}

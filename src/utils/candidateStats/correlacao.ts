/**
 * Correlação de Pearson do cruzamento voto × indicador municipal.
 * - null com menos de 2 pontos ou variância zero em qualquer eixo; sem arredondar, quem
 *   exibe decide a precisão.
 * - Abaixo de PEARSON_MIN_N (10) municípios plotados o coeficiente é ruído de amostra
 *   pequena: a interface mostra "amostra insuficiente" em vez de um número.
 */
export const PEARSON_MIN_N = 10;

export function pearson(points: ReadonlyArray<{ x: number; y: number }>): number | null {
  const n = points.length;
  if (n < 2) return null;
  let sumX = 0;
  let sumY = 0;
  for (const point of points) {
    sumX += point.x;
    sumY += point.y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let covXY = 0;
  let varX = 0;
  let varY = 0;
  for (const point of points) {
    const dx = point.x - meanX;
    const dy = point.y - meanY;
    covXY += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  if (varX === 0 || varY === 0) return null;
  return covXY / Math.sqrt(varX * varY);
}


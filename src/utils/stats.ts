/**
 * Estatística descritiva compartilhada (gráficos, relatórios, PDF).
 * Quantil por interpolação linear, tipo 7 (o mesmo do R e do NumPy); quantilOrdenado
 * exige lista já em ordem crescente. Amostra vazia dá null, nunca zero.
 */
export function quantilOrdenado(ordenado: readonly number[], p: number): number | null {
  if (ordenado.length === 0) return null;
  if (ordenado.length === 1) return ordenado[0];
  const posicao = (ordenado.length - 1) * p;
  const base = Math.floor(posicao);
  const resto = posicao - base;
  const proximo = ordenado[Math.min(base + 1, ordenado.length - 1)];
  return ordenado[base] + resto * (proximo - ordenado[base]);
}

export function quantil(values: readonly number[], p: number): number | null {
  return quantilOrdenado([...values].sort((a, b) => a - b), p);
}

export function mediana(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const ordenado = [...values].sort((a, b) => a - b);
  const meio = Math.floor(ordenado.length / 2);
  return ordenado.length % 2 === 0
    ? (ordenado[meio - 1] + ordenado[meio]) / 2
    : ordenado[meio];
}

/** Rótulos de pleito e de candidato e o tamanho inicial do ranking, comuns às seções do histórico. */
export const INITIAL_RANKING_SIZE = 10;

export function contestLabel(year: number, officeName: string, round: number) {
  return `${year} · ${officeName} · ${round}º turno`;
}

export function candidateLabel(number: string, name: string, party: string) {
  return `${number} · ${name}${party ? ` (${party})` : ""}`;
}

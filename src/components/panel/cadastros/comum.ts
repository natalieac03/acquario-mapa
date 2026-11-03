/**
 * Constantes e classes compartilhadas pelas seções da aba Cadastros.
 */
export const INITIAL_RANKING_SIZE = 10;

export function filterButtonClass(active: boolean) {
  return active ? "registration-filter--active" : "";
}

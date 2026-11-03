/**
 * Formatação numérica pt-BR, com UM Intl.NumberFormat por formato, criado uma vez:
 * criar Intl.NumberFormat é caro e, espalhado, deixa o mesmo número sair com casas
 * diferentes em telas diferentes.
 * - inteiro: separador de milhar (1.234.567); decimalPt: 0 a 1 casa (12,5 · 12);
 *   decimalFixo: casas fixas (decimalFixo(0.5, 2) -> "0,50"); moeda: reais sem centavos.
 * - percentual: 0 a 1 casa, sem espaço antes do sinal ("12,5%"); com `sinal`, positivo
 *   ganha "+" ("+3,2%") e negativo já vem com "-".
 */
const cache = new Map<string, Intl.NumberFormat>();

function formatador(chave: string, opcoes: Intl.NumberFormatOptions): Intl.NumberFormat {
  const existente = cache.get(chave);
  if (existente) return existente;
  const novo = new Intl.NumberFormat("pt-BR", opcoes);
  cache.set(chave, novo);
  return novo;
}

export function inteiro(valor: number): string {
  return formatador("inteiro", { maximumFractionDigits: 0 }).format(valor);
}

export function decimalPt(valor: number): string {
  return formatador("decimal", { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(
    valor,
  );
}

export function decimalFixo(valor: number, casas: number): string {
  return formatador(`fixo:${casas}`, {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(valor);
}

export function percentual(valor: number, opcoes: { sinal?: boolean } = {}): string {
  const prefixo = opcoes.sinal && valor > 0 ? "+" : "";
  return `${prefixo}${decimalPt(valor)}%`;
}

export function moeda(valor: number): string {
  return formatador("moeda", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(valor);
}

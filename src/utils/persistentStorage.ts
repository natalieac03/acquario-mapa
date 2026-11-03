/**
 * Preferências salvas no navegador (filtros, favoritos, histórico, recorte).
 * - As chaves levam a UF e o id do usuário ("acqr:<uf>:<id>"; sem login, "anonimo"):
 *   num computador compartilhado o histórico de uma pessoa não aparece para a outra, e
 *   uma instalação de outro estado não lê o recorte desta. No logout as chaves do
 *   usuário são apagadas; as chaves anteriores ao prefixo (CHAVES_LEGADAS) não
 *   pertencem a ninguém e também saem.
 * - Armazenamento negado (Safari privado, política de cookie), ilegível ou com cota
 *   cheia nunca derruba o mapa: leitura dá null e gravação/limpeza seguem sem efeito.
 * - Funções puras sobre um Storage recebido, para os testes rodarem sem navegador.
 */
export type ArmazenamentoSimples = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export const CHAVES_LEGADAS = [
  "acqr:territorial-selection:v1",
  "acqr:spectrum:v1",
  "acqr:registration-analysis:v1",
  "acqr:territorial-analysis:v1",
  "acqr:election-history:v1",
  "acqr:municipality-history:v1",
  "acqr:municipality-favorites:v1",
  "acqr:municipality-comparison:v1",
  "acqr:candidato:v1",
  "acqr:polling:v1",
  "acqr:campaign-registrations:demo:v1",
] as const;

export function prefixoDeArmazenamento(uf: string, usuarioId: string | null): string {
  return `acqr:${uf.toLowerCase()}:${usuarioId ?? "anonimo"}`;
}

export function navegador(): ArmazenamentoSimples | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function lerArmazenado(armazenamento: ArmazenamentoSimples | null, chave: string): unknown {
  if (!armazenamento) return null;
  try {
    const valor = armazenamento.getItem(chave);
    return valor ? (JSON.parse(valor) as unknown) : null;
  } catch {
    return null;
  }
}

export function gravarArmazenado(
  armazenamento: ArmazenamentoSimples | null,
  chave: string,
  valor: unknown,
): void {
  if (!armazenamento) return;
  try {
    armazenamento.setItem(chave, JSON.stringify(valor));
  } catch {
  }
}

export function limparPrefixo(armazenamento: ArmazenamentoSimples | null, prefixo: string): void {
  if (!armazenamento) return;
  try {
    const alvo = `${prefixo}:`;
    const chaves: string[] = [];
    for (let indice = 0; indice < armazenamento.length; indice += 1) {
      const chave = armazenamento.key(indice);
      if (chave?.startsWith(alvo)) chaves.push(chave);
    }
    for (const chave of chaves) armazenamento.removeItem(chave);
  } catch {
  }
}

export function limparChavesLegadas(armazenamento: ArmazenamentoSimples | null): void {
  if (!armazenamento) return;
  try {
    for (const chave of CHAVES_LEGADAS) armazenamento.removeItem(chave);
  } catch {
  }
}

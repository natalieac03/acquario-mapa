/**
 * Exceções das varreduras de código: o caminho que fica de fora e o motivo, como dado.
 *
 * O motivo mora na própria lista (não em comentário, que some numa limpeza) e cada
 * teste que usa uma lista confere com semMotivo() que nenhum ficou vazio. `arquivo` é
 * um caminho relativo à raiz do repositório ou um glob: `*` casa dentro de um trecho
 * do caminho, `**` casa qualquer profundidade (`** /node_modules` em qualquer pasta).
 */

export type Excecao = { readonly arquivo: string; readonly motivo: string };

function comoRegex(glob: string): RegExp {
  const corpo = glob
    .split("**")
    .map((trecho) => trecho.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*"))
    .join(".*");
  return new RegExp(`^${corpo}$`);
}

export function casa(lista: readonly Excecao[], caminho: string): boolean {
  return lista.some(({ arquivo }) =>
    arquivo.includes("*") ? comoRegex(arquivo).test(caminho) : arquivo === caminho,
  );
}

/** "lista: arquivo" de cada exceção sem motivo; vazio quando todas explicam por quê. */
export function semMotivo(listas: Record<string, readonly Excecao[]>): string[] {
  return Object.entries(listas).flatMap(([nome, lista]) =>
    lista.filter(({ motivo }) => motivo.trim() === "").map(({ arquivo }) => `${nome}: ${arquivo}`),
  );
}

/**
 * Traduz nomes de classe BEM para os nomes gerados por um CSS module.
 *
 * Os componentes escrevem `"stats-panel stats-panel--x"`; o que existe no módulo vira
 * o nome com escopo e o resto (classes globais compartilhadas, como `stats-window` ou
 * `sr-only`) passa intacto.
 */
export function classesDoModulo(estilos: Readonly<Record<string, string>>) {
  return (nomes: string | false | null | undefined): string | undefined => {
    if (typeof nomes !== "string") return undefined;
    return nomes
      .split(/\s+/)
      .filter(Boolean)
      .map((nome) => estilos[nome] ?? nome)
      .join(" ");
  };
}

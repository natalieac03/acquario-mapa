import type { SidebarTab } from "../types/workspace.ts";

/**
 * Os dois grupos do painel, e a que grupo cada aba pertence.
 *
 * A separação não é de arrumação: é de NATUREZA do dado. "Dados" é o que
 * descreve o território e a população — vale para quem quer que esteja usando
 * o sistema, e continuaria verdadeiro se a instalação trocasse de candidatura.
 * "Campanha" é o que pertence à equipe: cadastros próprios, seleção
 * estratégica, o recorte pessoal das emendas. Misturar os dois numa fileira só
 * fazia a tela sugerir que tudo ali é da campanha, inclusive o censo.
 *
 * Módulo PURO — sem React, sem `campanha.ts`, sem `localStorage`. É o que
 * permite a suíte provar as duas invariantes que quebram calado:
 *
 * 1. toda aba com botão pertence a EXATAMENTE um grupo (aba órfã some da
 *    interface sem erro de compilação — foi o que aconteceu com
 *    "oportunidades", montada e inalcançável);
 * 2. nenhuma aba aparece nos dois grupos.
 *
 * Rótulos e ícones NÃO moram aqui: eles vivem na definição de abas do painel,
 * que é quem sabe de interface. Aqui é só pertencimento e ordem.
 */

export type GrupoDoPainel = "dados" | "campanha";

export const GRUPOS: readonly GrupoDoPainel[] = ["dados", "campanha"];

export const GRUPO_PADRAO: GrupoDoPainel = "dados";

/**
 * A ordem dentro de cada grupo é a ordem de leitura da grade (4 por linha).
 * Em "dados" ela vai do geral ao específico; em "campanha", das ferramentas de
 * identidade e cadastro para as de análise e recorte.
 */
export const ABAS_POR_GRUPO: Record<GrupoDoPainel, readonly SidebarTab[]> = {
  dados: ["analysis", "elections", "emendas", "desastres", "spectrum", "polling"],
  campanha: [
    "candidate",
    "registrations",
    "social",
    "ads",
    "selection",
    "compare",
    "oportunidades",
    "emendasCandidato",
  ],
};

/**
 * Abas deliberadamente fora dos grupos.
 *
 * `overview` é o cartão do município clicado — contexto, não seção: fica
 * sempre visível, acima dos dois grupos. `history` não tem botão no painel
 * desde sempre; entra pela gaveta de áreas do cabeçalho.
 */
export const ABAS_FORA_DOS_GRUPOS: readonly SidebarTab[] = ["overview", "history"];

export function ehGrupo(valor: unknown): valor is GrupoDoPainel {
  return typeof valor === "string" && (GRUPOS as readonly string[]).includes(valor);
}

/**
 * Lê o grupo persistido sem confiar nele. Valor estranho no armazenamento —
 * de uma versão anterior, de outra aba do navegador, de alguém editando à mão
 * — vira o padrão em vez de deixar o painel sem grade nenhuma.
 */
export function sanitizarGrupo(valor: unknown): GrupoDoPainel {
  return ehGrupo(valor) ? valor : GRUPO_PADRAO;
}

/** A que grupo a aba pertence; `null` para as que ficam fora dos dois. */
export function grupoDaAba(aba: SidebarTab): GrupoDoPainel | null {
  for (const grupo of GRUPOS) {
    if (ABAS_POR_GRUPO[grupo].includes(aba)) return grupo;
  }
  return null;
}

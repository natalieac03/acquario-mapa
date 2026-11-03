/**
 * Os dois grupos do painel e a que grupo cada aba pertence. "Dados" descreve o território
 * e a população e continuaria verdadeiro com outra candidatura; "Campanha" é da equipe
 * (cadastros, seleção, comparação, redes). Módulo puro, para a suíte provar que toda aba
 * com botão está em exatamente um grupo: aba órfã some da interface sem erro nenhum.
 * Rótulos e ícones moram na definição de abas do painel; aqui é só pertencimento e ordem
 * (a ordem de leitura da grade, quatro por linha).
 */
import type { SidebarTab } from "../types/workspace.ts";

export type GrupoDoPainel = "dados" | "campanha";

export const GRUPOS: readonly GrupoDoPainel[] = ["dados", "campanha"];

export const GRUPO_PADRAO: GrupoDoPainel = "dados";

export const ABAS_POR_GRUPO: Record<GrupoDoPainel, readonly SidebarTab[]> = {
  dados: ["analysis", "elections", "emendas", "desastres", "spectrum", "polling"],
  campanha: ["candidate", "registrations", "social", "ads", "selection", "compare"],
};

export const ABAS_FORA_DOS_GRUPOS: readonly SidebarTab[] = ["overview", "history"];

export function ehGrupo(valor: unknown): valor is GrupoDoPainel {
  return typeof valor === "string" && (GRUPOS as readonly string[]).includes(valor);
}

export function sanitizarGrupo(valor: unknown): GrupoDoPainel {
  return ehGrupo(valor) ? valor : GRUPO_PADRAO;
}

export function grupoDaAba(aba: SidebarTab): GrupoDoPainel | null {
  return GRUPOS.find((grupo) => ABAS_POR_GRUPO[grupo].includes(aba)) ?? null;
}

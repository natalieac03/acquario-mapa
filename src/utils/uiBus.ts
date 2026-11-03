/**
 * Canal mínimo entre o cabeçalho e o painel lateral: pub/sub de UM evento tipado.
 * O menu mora no App e as abas moram no painel, carregado sob demanda com o mapa
 * (React.lazy). Só eventos de interface entram aqui; dados têm seus hooks.
 * Pedido feito antes de o painel montar (mapa ainda carregando) fica guardado (só o
 * último) e é entregue na assinatura; sem isso o clique no menu cairia no vazio.
 */
import type { SidebarTab } from "../types/workspace";


type AssinanteAbrirAba = (aba: SidebarTab) => void;

const assinantes = new Set<AssinanteAbrirAba>();

let pendente: SidebarTab | null = null;

export function pedirAbrirAba(aba: SidebarTab): void {
  if (assinantes.size === 0) {
    pendente = aba;
    return;
  }
  for (const assinante of assinantes) assinante(aba);
}

export function assinarAbrirAba(assinante: AssinanteAbrirAba): () => void {
  assinantes.add(assinante);
  if (pendente !== null) {
    const aba = pendente;
    pendente = null;
    assinante(aba);
  }
  return () => {
    assinantes.delete(assinante);
  };
}

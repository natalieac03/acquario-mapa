/**
 * Store do hover do mapa: valor que muda a cada movimento do mouse, guardado
 * fora do estado do React. Só quem assina (o tooltip e o destaque do polígono)
 * re-renderiza; mapa, modelos derivados e painel lateral não.
 */
import { useSyncExternalStore } from "react";

export type StoreDeHover<T> = {
  ler: () => T;
  definir: (valor: T) => void;
  assinar: (aviso: () => void) => () => void;
};

export function criarStoreDeHover<T>(inicial: T): StoreDeHover<T> {
  let atual = inicial;
  const ouvintes = new Set<() => void>();
  return {
    ler: () => atual,
    definir: (valor) => {
      if (Object.is(valor, atual)) return;
      atual = valor;
      for (const aviso of ouvintes) aviso();
    },
    assinar: (aviso) => {
      ouvintes.add(aviso);
      return () => ouvintes.delete(aviso);
    },
  };
}

export function useStoreDeHover<T>(store: StoreDeHover<T>): T {
  return useSyncExternalStore(store.assinar, store.ler, store.ler);
}

import { useCallback, useEffect, useState } from "react";
import {
  type GrupoDoPainel,
  sanitizarGrupo,
} from "../utils/painelGrupos";

/**
 * O grupo escolhido no painel, guardado entre aberturas.
 *
 * Mesmo padrão de `useTerritorialSelection` e companhia: uma chave própria,
 * leitura tolerante a falha e escrita que não derruba a tela quando o
 * armazenamento está indisponível (aba anônima, site data bloqueado).
 *
 * Por que persistir só o GRUPO e não a aba: o grupo é uma escolha de contexto
 * de trabalho — quem está operando a campanha volta para a campanha —, e a
 * aba é uma escolha de pergunta, que muda a cada município clicado. Fechar o
 * painel continua devolvendo a aba ao Resumo, como sempre devolveu; o que não
 * pode mais é jogar fora o contexto junto.
 */

const CHAVE = "acqr:painel-grupo:v1";

function ler(): unknown {
  if (typeof window === "undefined") return null;
  try {
    const valor = window.localStorage.getItem(CHAVE);
    return valor ? (JSON.parse(valor) as unknown) : null;
  } catch {
    return null;
  }
}

function escrever(valor: GrupoDoPainel): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(valor));
  } catch {
    // O painel segue funcional sem armazenamento — perde só a memória.
  }
}

export function useGrupoDoPainel() {
  const [grupo, definirGrupo] = useState<GrupoDoPainel>(() => sanitizarGrupo(ler()));

  useEffect(() => escrever(grupo), [grupo]);

  const trocarGrupo = useCallback((proximo: GrupoDoPainel) => {
    definirGrupo(sanitizarGrupo(proximo));
  }, []);

  return { grupo, trocarGrupo };
}

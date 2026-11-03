/**
 * O grupo escolhido no painel, guardado entre aberturas pela chave do usuário (valor salvo
 * estranho vira o padrão). Persiste o grupo e não a aba: o grupo é o contexto de trabalho,
 * a aba muda a cada município clicado.
 */
import { useCallback } from "react";
import { type GrupoDoPainel, sanitizarGrupo } from "../utils/painelGrupos";
import { usePersistentState } from "./usePersistentState";

export function useGrupoDoPainel() {
  const [grupo, definirGrupo] = usePersistentState<GrupoDoPainel>("painel-grupo", sanitizarGrupo);
  const trocarGrupo = useCallback((proximo: GrupoDoPainel) => definirGrupo(sanitizarGrupo(proximo)), [definirGrupo]);
  return { grupo, trocarGrupo };
}

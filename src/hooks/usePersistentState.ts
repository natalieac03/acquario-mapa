/**
 * useState que sobrevive ao recarregamento, numa chave do usuário logado.
 *
 * - O valor bruto salvo (ou o externo) SEMPRE passa pelo sanitizador: o que vem
 *   do navegador é dado não confiável, de outra versão do app ou adulterado.
 * - `origem` decide o valor inicial (padrão: o salvo); hooks que aceitam valor
 *   externo, como link compartilhado, decidem ali quem vence.
 * - `gravar: false` não grava (ex.: base local de cadastros fora do modo demo).
 */
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { useAuth } from "../auth/context";
import { gravarArmazenado, lerArmazenado, navegador } from "../utils/persistentStorage";

type Opcoes = {
  origem?: (lerSalvo: () => unknown) => unknown;
  gravar?: boolean;
};

export function usePersistentState<T>(
  chave: string,
  sanitizar: (bruto: unknown) => T,
  opcoes: Opcoes = {},
): [T, Dispatch<SetStateAction<T>>] {
  const { storagePrefix } = useAuth();
  const chaveCompleta = `${storagePrefix}:${chave}`;
  const gravar = opcoes.gravar ?? true;
  const [valor, setValor] = useState<T>(() => {
    const lerSalvo = () => lerArmazenado(navegador(), chaveCompleta);
    return sanitizar(opcoes.origem ? opcoes.origem(lerSalvo) : lerSalvo());
  });

  useEffect(() => {
    if (gravar) gravarArmazenado(navegador(), chaveCompleta, valor);
  }, [chaveCompleta, gravar, valor]);

  return [valor, setValor];
}

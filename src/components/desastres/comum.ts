/**
 * Peças da janela de Desastres que não são JSX: nomes de mês, anos disponíveis e
 * o fechamento por Escape.
 *
 * - Meses saem do Intl (nunca lista escrita à mão), com a inicial maiúscula.
 * - Os anos vêm de /desastres/status (years): carga nova do S2ID aparece sozinha.
 *   Sem status, a série já carregada cobre; o ano selecionado entra sempre, para
 *   o seletor nunca ficar sem a opção em vigor.
 * - Escape fecha e o foco vai para o botão de fechar, como nas outras janelas.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../auth/api";

const FORMATO_MES = new Intl.DateTimeFormat("pt-BR", { month: "long" });

export const MESES = Array.from({ length: 12 }, (_, indice) => {
  const nome = FORMATO_MES.format(new Date(Date.UTC(2000, indice, 1)));
  return { numero: indice + 1, nome: nome.charAt(0).toUpperCase() + nome.slice(1) };
});

function useAnosPublicados(): number[] {
  const [anos, setAnos] = useState<number[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ years?: number[] }>("/desastres/status", { signal: controller.signal })
      .then((resposta) => {
        if (!controller.signal.aborted) {
          setAnos((resposta.years ?? []).map(Number).filter(Number.isFinite));
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  return anos;
}

export function useAnosDisponiveis(serie: readonly { ano: number }[], anoSelecionado: number | null) {
  const anosPublicados = useAnosPublicados();
  return useMemo(() => {
    const conjunto = new Set<number>(anosPublicados);
    for (const ponto of serie) conjunto.add(ponto.ano);
    if (anoSelecionado !== null) conjunto.add(anoSelecionado);
    return [...conjunto].sort((a, b) => b - a);
  }, [anosPublicados, serie, anoSelecionado]);
}

export function useFecharComEscape(onClose: () => void) {
  const fecharRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    fecharRef.current?.focus();
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onClose();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onClose]);
  return fecharRef;
}

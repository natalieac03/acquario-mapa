/**
 * Comportamento da gaveta de áreas do cabeçalho: desmontagem atrasada pelo tempo da
 * animação de saída (sem espera com movimento reduzido), Escape e armadilha de foco
 * enquanto aberta, e o foco de volta ao ☰ só quando a gaveta de fato esteve aberta.
 */
import { useEffect, useRef, useState, type RefObject } from "react";

const FOCAVEIS = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

function useMontagemAnimada(aberto: boolean) {
  const [montado, setMontado] = useState(false);
  useEffect(() => {
    if (aberto) {
      setMontado(true);
      return;
    }
    if (!montado) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMontado(false);
      return;
    }
    const tempo = setTimeout(() => setMontado(false), 190);
    return () => clearTimeout(tempo);
  }, [aberto, montado]);
  return montado;
}

function prenderTab(evento: KeyboardEvent, caixa: HTMLElement) {
  const lista = Array.from(caixa.querySelectorAll<HTMLElement>(FOCAVEIS)).filter(
    (elemento) => !elemento.hasAttribute("disabled"),
  );
  if (lista.length === 0) return;
  const primeiro = lista[0];
  const ultimo = lista[lista.length - 1];
  const ativo = document.activeElement;
  const dentro = ativo instanceof Node && caixa.contains(ativo);
  if (evento.shiftKey && (ativo === primeiro || !dentro)) {
    evento.preventDefault();
    ultimo.focus();
  } else if (!evento.shiftKey && (ativo === ultimo || !dentro)) {
    evento.preventDefault();
    primeiro.focus();
  }
}

function useArmadilhaDeFoco(ativa: boolean, painel: RefObject<HTMLDivElement | null>, fechar: () => void) {
  useEffect(() => {
    const caixa = painel.current;
    if (!ativa || !caixa) return;
    caixa.querySelector<HTMLElement>(FOCAVEIS)?.focus();
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") fechar();
      else if (evento.key === "Tab") prenderTab(evento, caixa);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [ativa, painel, fechar]);
}

function useDevolverFoco(aberto: boolean, gatilho: RefObject<HTMLButtonElement | null>) {
  const estavaAberta = useRef(false);
  useEffect(() => {
    if (aberto) {
      estavaAberta.current = true;
      return;
    }
    if (!estavaAberta.current) return;
    estavaAberta.current = false;
    gatilho.current?.focus();
  }, [aberto, gatilho]);
}

export function useGaveta() {
  const [aberto, setAberto] = useState(false);
  const gatilho = useRef<HTMLButtonElement | null>(null);
  const painel = useRef<HTMLDivElement | null>(null);
  const montado = useMontagemAnimada(aberto);
  const fechar = useRef(() => setAberto(false)).current;
  useArmadilhaDeFoco(aberto && montado, painel, fechar);
  useDevolverFoco(aberto, gatilho);
  return { aberto, montado, gatilho, painel, fechar, alternar: () => setAberto((atual) => !atual) };
}

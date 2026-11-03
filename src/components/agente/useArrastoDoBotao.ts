/**
 * Arrasto do botão flutuante do agente.
 *
 * O robô fica sobre o mapa, e mapa é conteúdo: em vez de um canto fixo (que
 * atrapalharia alguém em outra tela), a posição é do usuário e é lembrada entre
 * sessões. Sem persistência (aba anônima, storage cheio) a posição vale só para
 * a sessão, sem erro. Distinguir arrastar de clicar importa: sem limiar, todo
 * arrasto terminaria abrindo o painel; seis pixels separam a intenção sem exigir
 * precisão de quem só quer clicar. O botão fica preso à janela: arrastado para
 * fora, não teria como voltar.
 */
import { useRef, useState, type Dispatch, type SetStateAction } from "react";

const LIMIAR_ARRASTO = 6;
const CHAVE_POSICAO = "acquario:agente:posicao";

type Posicao = { x: number; y: number };

function lerPosicaoSalva(): Posicao | null {
  try {
    const salvo = localStorage.getItem(CHAVE_POSICAO);
    return salvo ? (JSON.parse(salvo) as Posicao) : null;
  } catch {
    return null;
  }
}

function salvarPosicao(posicao: Posicao) {
  try {
    localStorage.setItem(CHAVE_POSICAO, JSON.stringify(posicao));
  } catch {
  }
}

export function useArrastoDoBotao(setAberto: Dispatch<SetStateAction<boolean>>) {
  const [posicao, setPosicao] = useState<Posicao | null>(lerPosicaoSalva);
  const arrastoRef = useRef<{
    inicioX: number;
    inicioY: number;
    baseX: number;
    baseY: number;
    moveu: boolean;
  } | null>(null);
  const botaoRef = useRef<HTMLButtonElement | null>(null);

  const aoPressionar = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const alvo = botaoRef.current;
    if (!alvo) return;
    const caixa = alvo.getBoundingClientRect();
    arrastoRef.current = {
      inicioX: evento.clientX,
      inicioY: evento.clientY,
      baseX: caixa.left,
      baseY: caixa.top,
      moveu: false,
    };
    alvo.setPointerCapture(evento.pointerId);
  };

  const aoMover = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const arrasto = arrastoRef.current;
    if (!arrasto) return;
    const dx = evento.clientX - arrasto.inicioX;
    const dy = evento.clientY - arrasto.inicioY;
    if (!arrasto.moveu && Math.hypot(dx, dy) < LIMIAR_ARRASTO) return;
    arrasto.moveu = true;
    const tamanho = botaoRef.current?.offsetWidth ?? 52;
    setPosicao({
      x: Math.min(Math.max(arrasto.baseX + dx, 8), window.innerWidth - tamanho - 8),
      y: Math.min(Math.max(arrasto.baseY + dy, 8), window.innerHeight - tamanho - 8),
    });
  };

  const aoSoltar = (evento: React.PointerEvent<HTMLButtonElement>) => {
    const arrasto = arrastoRef.current;
    arrastoRef.current = null;
    botaoRef.current?.releasePointerCapture(evento.pointerId);
    if (!arrasto) return;
    if (!arrasto.moveu) {
      setAberto((atual) => !atual);
      return;
    }
    setPosicao((atual) => {
      if (atual) salvarPosicao(atual);
      return atual;
    });
  };

  return { posicao, botaoRef, aoPressionar, aoMover, aoSoltar };
}

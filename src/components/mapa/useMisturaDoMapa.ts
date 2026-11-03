/**
 * Linhas do mapa por cima da cor: o mapa base fica em tons de cinza e a camada dos
 * municípios se mistura a ele por multiplicação. A cor tinge o mapa como um filtro, e
 * estradas, rios, divisas e nomes (escuros) continuam visíveis através dela. O cinza é o
 * que mantém a cor fiel: multiplicar sobre o verde do terreno puxaria tudo para o marrom.
 *
 * O Google não expõe a camada de dados (map.data) nem a dos blocos do mapa base. A cada
 * "idle", acha-se o ancestral comum de um bloco de dados (canvas) e de um bloco do mapa
 * base (img) e marcam-se os dois ramos com classes; o CSS faz o resto. Se o Google mudar
 * a estrutura, nada quebra: só a mistura deixa de acontecer.
 */
import { useEffect } from "react";

const DADOS = "mapa-camada-dados";
const BASE = "mapa-camada-base";

function blocoVisivel(raiz: HTMLElement, seletor: string) {
  return Array.from(raiz.querySelectorAll<HTMLElement>(seletor)).find(
    (elemento) => elemento.getBoundingClientRect().width >= 200,
  );
}

function ancestrais(elemento: HTMLElement | null) {
  const lista: HTMLElement[] = [];
  for (let atual = elemento; atual; atual = atual.parentElement) lista.push(atual);
  return lista;
}

export function aplicarMistura(raiz: HTMLElement) {
  const dado = blocoVisivel(raiz, "canvas");
  const base = blocoVisivel(raiz, "img");
  if (!dado || !base) return;
  const doDado = ancestrais(dado);
  const daBase = new Set(ancestrais(base));
  const indice = doDado.findIndex((elemento) => daBase.has(elemento));
  if (indice < 1) return;
  const comum = doDado[indice];
  const ramoDosDados = doDado[indice - 1];
  ramoDosDados.classList.add(DADOS);
  for (const filho of Array.from(comum.children)) {
    if (filho !== ramoDosDados && filho.contains(base)) filho.classList.add(BASE);
  }
}

export function useMisturaDoMapa(map: google.maps.Map | null) {
  useEffect(() => {
    if (!map) return;
    const aplicar = () => aplicarMistura(map.getDiv());
    const ouvintes = [map.addListener("idle", aplicar), map.addListener("tilesloaded", aplicar)];
    aplicar();
    return () => ouvintes.forEach((ouvinte) => ouvinte.remove());
  }, [map]);
}

/**
 * Tema visual do PDF, derivado da cor principal configurável.
 *
 * - A rampa dos gráficos é DERIVADA da cor principal, não uma segunda lista de
 *   hexadecimais a manter em sincronia: uma matiz em três passos (45% de branco, a
 *   própria cor, 35% de preto). Com o padrão #c1121f dá #dd7d84 → #c1121f → #7d0c14:
 *   luminosidade monótona, ΔL adjacente acima de 0,06, ponta clara em 2,86:1 contra
 *   o papel branco; em cinza, 0,32 / 0,12 / 0,05 de luminância relativa.
 * - O cinza de "sem dado" é o mesmo do mapa e das legendas da tela.
 * - `misturar` interpola linearmente: peso 0 devolve `a`, 1 devolve `b`.
 */
import { MISSING_DATA_COLOR } from "../electorate.ts";

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const limpo = hex.replace("#", "").trim();
  const cheio =
    limpo.length === 3
      ? limpo
          .split("")
          .map((canal) => canal + canal)
          .join("")
      : limpo;
  return [
    Number.parseInt(cheio.slice(0, 2), 16),
    Number.parseInt(cheio.slice(2, 4), 16),
    Number.parseInt(cheio.slice(4, 6), 16),
  ];
}

export function misturar(a: RGB, b: RGB, peso: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * peso),
    Math.round(a[1] + (b[1] - a[1]) * peso),
    Math.round(a[2] + (b[2] - a[2]) * peso),
  ];
}

const BRANCO: RGB = [255, 255, 255];

const PRETO: RGB = [0, 0, 0];

export const COR_PRINCIPAL_PADRAO = "#c1121f";

const PESO_CLARO = 0.45;

const PESO_ESCURO = 0.35;

export type PdfTheme = {
  marca: RGB;
  rampa: [RGB, RGB, RGB];
  superficie: RGB;
  superficieForte: RGB;
  branco: RGB;
  tinta: RGB;
  tintaSuave: RGB;
  tintaFraca: RGB;
  linha: RGB;
  semDado: RGB;
};

export function criarTemaPdf(corPrincipal = COR_PRINCIPAL_PADRAO): PdfTheme {
  const marca = hexToRgb(corPrincipal);
  return {
    marca,
    rampa: [
      misturar(marca, BRANCO, PESO_CLARO),
      marca,
      misturar(marca, PRETO, PESO_ESCURO),
    ],
    superficie: hexToRgb("#f6f3f2"),
    superficieForte: hexToRgb("#ebe5e3"),
    branco: BRANCO,
    tinta: hexToRgb("#201b1a"),
    tintaSuave: hexToRgb("#554e4c"),
    tintaFraca: hexToRgb("#6e6560"),
    linha: hexToRgb("#e1dad8"),
    semDado: hexToRgb(MISSING_DATA_COLOR),
  };
}

export const TEMA_PADRAO = criarTemaPdf();

/**
 * Texto e tipografia do PDF com as fontes padrão (cp1252).
 *
 * - `toPdfText`: acentuação portuguesa passa intacta (está toda em Latin-1);
 *   símbolos conhecidos fora do cp1252 viram equivalente legível; o que sobrar
 *   fora do cp1252 (inclusive a faixa extra 0x80–0x9F) perde os diacríticos e, em
 *   último caso, some.
 * - `escreverVertical` (título do eixo y) não usa `align: "center"`: com `angle`, o
 *   jsPDF alinha ANTES de girar e desloca o texto meia largura para a esquerda,
 *   jogando o rótulo para fora da margem. O começo é calculado à mão, subindo de
 *   `centro + largura/2`.
 * - `paragrafo` quebra e devolve a altura ocupada; `encurtar` usa reticências,
 *   nunca corta seco.
 */
import type { jsPDF } from "jspdf";
import type { RGB } from "./tema.ts";

const SUBSTITUICOES: Record<string, string> = {
  "→": "->",
  "←": "<-",
  "↑": "^",
  "↓": "v",
  "≥": ">=",
  "≤": "<=",
  "≠": "!=",
  "≈": "~",
  "⁰": "0",
  "′": "'",
  "″": '"',
  "∞": "infinito",
  "ρ": "rho",
  "−": "-",
  "√": "raiz de ",
  "×": "x",
};

const CP1252_EXTRA = new Set([
  "€", "‚", "ƒ", "„", "…", "†", "‡",
  "ˆ", "‰", "Š", "‹", "Œ", "Ž", "‘",
  "’", "“", "”", "•", "–", "—", "˜",
  "™", "š", "›", "œ", "ž", "Ÿ",
]);

export function toPdfText(value: string): string {
  let saida = "";
  for (const char of value) {
    const substituto = SUBSTITUICOES[char];
    if (substituto !== undefined) {
      saida += substituto;
      continue;
    }
    const codigo = char.codePointAt(0) ?? 0;
    if (codigo < 0x80 || (codigo >= 0xa0 && codigo <= 0xff)) {
      saida += char;
      continue;
    }
    if (CP1252_EXTRA.has(char)) {
      saida += char;
      continue;
    }
    const semAcento = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    saida += [...semAcento].every((item) => (item.codePointAt(0) ?? 0) <= 0xff)
      ? semAcento
      : "";
  }
  return saida;
}

export function definirTexto(
  doc: jsPDF,
  size: number,
  color: RGB,
  style: "normal" | "bold" | "italic" = "normal",
) {
  doc.setFont("helvetica", style);
  doc.setFontSize(size);
  doc.setTextColor(color[0], color[1], color[2]);
}

export function quebrar(doc: jsPDF, texto: string, largura: number): string[] {
  return doc.splitTextToSize(toPdfText(texto), largura) as string[];
}

export function escreverVertical(
  doc: jsPDF,
  texto: string,
  x: number,
  centroY: number,
) {
  const pronto = toPdfText(texto);
  doc.text(pronto, x, centroY + doc.getTextWidth(pronto) / 2, { angle: 90 });
}

export function paragrafo(
  doc: jsPDF,
  texto: string,
  { x, y, largura, alturaLinha }: { x: number; y: number; largura: number; alturaLinha: number },
) {
  const linhas = quebrar(doc, texto, largura);
  linhas.forEach((linha, indice) => {
    doc.text(linha, x, y + indice * alturaLinha);
  });
  return linhas.length * alturaLinha;
}

export function encurtar(doc: jsPDF, texto: string, largura: number): string {
  const pronto = toPdfText(texto);
  if (doc.getTextWidth(pronto) <= largura) return pronto;
  let corte = pronto;
  while (corte.length > 1 && doc.getTextWidth(`${corte}…`) > largura) {
    corte = corte.slice(0, -1);
  }
  return `${corte.trimEnd()}…`;
}

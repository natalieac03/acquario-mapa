/** Primitivas de cor do jsPDF: preenchimento e traço (cor e espessura). */
import type { jsPDF } from "jspdf";
import type { RGB } from "./tema.ts";

export function preencher(doc: jsPDF, cor: RGB) {
  doc.setFillColor(cor[0], cor[1], cor[2]);
}

export function tracar(doc: jsPDF, cor: RGB, espessura: number) {
  doc.setDrawColor(cor[0], cor[1], cor[2]);
  doc.setLineWidth(espessura);
}

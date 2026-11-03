/** Tira de distribuição do PDF: caixa, mediana e um ponto por município. */
import { decimalFixo } from "../format.ts";
import type { ReportAxisSpec } from "../reportModel/index.ts";
import { criarEscala, resumirCaixa } from "./escala.ts";
import { type Caixa, FIO, type Pincel, T_LEGENDA, T_MARCA, T_TICK } from "./layout.ts";
import { preencher, tracar } from "./primitivas.ts";
import { definirTexto } from "./texto.ts";

export function desenharTira(
  { doc, tema }: Pincel,
  caixa: Caixa,
  { values, axis }: { values: readonly number[]; axis: ReportAxisSpec },
) {
  const escala = criarEscala(values, axis, { inicio: caixa.x, fim: caixa.x + caixa.largura }, 2);
  const centro = caixa.y + caixa.altura * 0.42;
  const resumo = resumirCaixa(values);

  tracar(doc, tema.linha, FIO);
  doc.line(caixa.x, caixa.y + caixa.altura - 4.6, caixa.x + caixa.largura, caixa.y + caixa.altura - 4.6);
  definirTexto(doc, T_TICK, tema.tintaFraca);
  const primeiro = escala.ticks[0];
  const ultimo = escala.ticks[escala.ticks.length - 1];
  if (primeiro) doc.text(primeiro.texto, caixa.x, caixa.y + caixa.altura - 1.4);
  if (ultimo && ultimo !== primeiro) {
    doc.text(ultimo.texto, caixa.x + caixa.largura, caixa.y + caixa.altura - 1.4, {
      align: "right",
    });
  }

  if (!resumo) {
    definirTexto(doc, T_LEGENDA, tema.semDado);
    doc.text("sem dado", caixa.x, centro);
    return;
  }

  const altura = 4.4;
  tracar(doc, tema.tintaFraca, FIO);
  doc.line(escala.para(resumo.minimo), centro, escala.para(resumo.maximo), centro);
  const x1 = escala.para(resumo.q1);
  const x3 = escala.para(resumo.q3);
  preencher(doc, tema.rampa[0]);
  doc.rect(x1, centro - altura / 2, Math.max(0.6, x3 - x1), altura, "F");
  tracar(doc, tema.branco, 0.6);
  doc.line(
    escala.para(resumo.mediana),
    centro - altura / 2,
    escala.para(resumo.mediana),
    centro + altura / 2,
  );
  preencher(doc, tema.rampa[2]);
  for (const valor of values) {
    if (!Number.isFinite(valor)) continue;
    if (escala.log && valor <= 0) continue;
    doc.circle(escala.para(valor), centro + altura / 2 + 1.8, 0.42, "F");
  }
  definirTexto(doc, T_MARCA, tema.tintaFraca);
  doc.text(
    `mediana ${decimalFixo(resumo.mediana, axis.decimals ?? 1)}`,
    caixa.x,
    centro - altura / 2 - 1.4,
  );
}

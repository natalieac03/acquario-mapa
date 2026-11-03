/**
 * Blocos do corpo do relatório em PDF: títulos, parágrafos, cartões, links e
 * gráficos, sempre reservando espaço antes de desenhar.
 *
 * - Depois do título de seção precisa caber um corpo mínimo (24 mm), para não sair
 *   título órfão no pé da página na versão resumida, que não quebra folha a cada
 *   seção (em seção que começa em página nova nunca dispara: sobram 259 mm).
 * - Subtítulo reserva 26 mm: ele e mais três linhas do que vem depois.
 * - Parágrafo curto nunca é partido; longo quebra por linha, com pelo menos duas
 *   linhas em cada página (viúva de uma linha só lê como erro).
 * - Link é clicável: o endereço é o texto e o retângulo acompanha a linha.
 * - Gráfico é indivisível (título, desenho, descrição e fonte na mesma página): se
 *   não couber, a página vira ANTES de desenhar qualquer traço.
 */
import { definirTexto, desenharGrafico, encurtar, medirGrafico, paragrafo, quebrar } from "../pdfDraw/index.ts";
import type { ReportSource } from "../reportModel/index.ts";
import { ALTURA, MARGEM, RODAPE, TOPO, UTIL, garantirEspaco, type Contexto } from "./pagina.ts";

const CORPO_MINIMO_APOS_TITULO = 24;

export function tituloSecao(ctx: Contexto, texto: string, sub?: string) {
  const { doc, tema } = ctx;
  definirTexto(doc, 7.4, tema.tintaSuave);
  const alturaSub = sub ? quebrar(doc, sub, UTIL).length * 3.6 : 0;
  garantirEspaco(ctx, 14 + alturaSub + CORPO_MINIMO_APOS_TITULO);
  definirTexto(doc, 14, tema.marca, "bold");
  doc.text(encurtar(doc, texto, UTIL), MARGEM, ctx.y + 4);
  ctx.y += 6.4;
  if (sub) {
    definirTexto(doc, 7.4, tema.tintaSuave);
    ctx.y += paragrafo(doc, sub, { x: MARGEM, y: ctx.y + 1, largura: UTIL, alturaLinha: 3.6 }) + 0.6;
  }
  doc.setDrawColor(tema.marca[0], tema.marca[1], tema.marca[2]);
  doc.setLineWidth(0.5);
  doc.line(MARGEM, ctx.y + 1, MARGEM + UTIL, ctx.y + 1);
  ctx.y += 5.5;
}

export function subtitulo(ctx: Contexto, texto: string) {
  const { doc, tema } = ctx;
  garantirEspaco(ctx, 26);
  definirTexto(doc, 10, tema.tinta, "bold");
  doc.text(encurtar(doc, texto, UTIL), MARGEM, ctx.y + 3.4);
  ctx.y += 5;
  doc.setDrawColor(tema.linha[0], tema.linha[1], tema.linha[2]);
  doc.setLineWidth(0.2);
  doc.line(MARGEM, ctx.y, MARGEM + UTIL, ctx.y);
  ctx.y += 3.4;
}

export function blocoParagrafo(ctx: Contexto, texto: string, suave: boolean) {
  const { doc, tema } = ctx;
  definirTexto(doc, 8.6, suave ? tema.tintaFraca : tema.tinta);
  const linhas = quebrar(doc, texto, UTIL);
  garantirEspaco(ctx, Math.min(linhas.length, 3) * 4.1);
  for (const linha of linhas) {
    garantirEspaco(ctx, 4.1);
    doc.text(linha, MARGEM, ctx.y + 3);
    ctx.y += 4.1;
  }
  ctx.y += 2.2;
}

export function blocoLista(ctx: Contexto, itens: readonly string[]) {
  const { doc, tema } = ctx;
  const recuo = 4.6;
  for (const item of itens) {
    definirTexto(doc, 8.6, tema.tinta);
    const linhas = quebrar(doc, item, UTIL - recuo);
    garantirEspaco(ctx, Math.min(linhas.length, 3) * 4.1 + 1);
    definirTexto(doc, 8.6, tema.marca, "bold");
    doc.text("•", MARGEM, ctx.y + 3);
    definirTexto(doc, 8.6, tema.tinta);
    linhas.forEach((linha, indice) => {
      if (indice > 0) garantirEspaco(ctx, 4.1);
      doc.text(linha, MARGEM + recuo, ctx.y + 3);
      ctx.y += 4.1;
    });
    ctx.y += 1.2;
  }
  ctx.y += 1.4;
}

const CARTAO_ALTURA = 25;
const CARTAO_ESPACO = 4;

export function blocoCartoes(
  ctx: Contexto,
  itens: ReadonlyArray<{ label: string; value: string; note?: string }>,
  colunas: number,
) {
  const { doc, tema } = ctx;
  if (itens.length === 0) return;
  const largura = (UTIL - CARTAO_ESPACO * (colunas - 1)) / colunas;
  itens.forEach((item, indice) => {
    const coluna = indice % colunas;
    if (coluna === 0) garantirEspaco(ctx, CARTAO_ALTURA + 2);
    const x = MARGEM + coluna * (largura + CARTAO_ESPACO);
    const y = ctx.y;
    doc.setFillColor(tema.superficie[0], tema.superficie[1], tema.superficie[2]);
    doc.roundedRect(x, y, largura, CARTAO_ALTURA, 1.6, 1.6, "F");
    doc.setFillColor(tema.marca[0], tema.marca[1], tema.marca[2]);
    doc.rect(x, y, 1.2, CARTAO_ALTURA, "F");
    definirTexto(doc, 7, tema.tintaFraca, "bold");
    doc.text(
      encurtar(doc, item.label.toUpperCase(), largura - 7),
      x + 4.4,
      y + 5.6,
    );
    definirTexto(doc, 15, tema.tinta, "bold");
    doc.text(encurtar(doc, item.value, largura - 7), x + 4.4, y + 14);
    if (item.note) {
      definirTexto(doc, 6.8, tema.tintaSuave);
      quebrar(doc, item.note, largura - 7)
        .slice(0, 2)
        .forEach((texto, posicao) =>
          doc.text(texto, x + 4.4, y + 18.4 + posicao * 3.2),
        );
    }
    if (coluna === colunas - 1) ctx.y += CARTAO_ALTURA + CARTAO_ESPACO;
  });
  if (itens.length % colunas !== 0) ctx.y += CARTAO_ALTURA + CARTAO_ESPACO;
  ctx.y += 1.6;
}

export function blocoCampos(
  ctx: Contexto,
  itens: ReadonlyArray<{ label: string; value: string }>,
  colunas: number,
) {
  const { doc, tema } = ctx;
  const largura = (UTIL - 4 * (colunas - 1)) / colunas;
  for (let inicio = 0; inicio < itens.length; inicio += colunas) {
    const linha = itens.slice(inicio, inicio + colunas);
    definirTexto(doc, 8, tema.tinta);
    const alturas = linha.map(
      (item) => quebrar(doc, item.value, largura).length * 3.6,
    );
    const alturaLinha = Math.max(...alturas) + 4.6;
    garantirEspaco(ctx, alturaLinha + 1);
    linha.forEach((item, coluna) => {
      const x = MARGEM + coluna * (largura + 4);
      definirTexto(doc, 6.8, tema.tintaFraca);
      doc.text(encurtar(doc, item.label, largura), x, ctx.y + 2.6);
      definirTexto(doc, 8, tema.tinta);
      quebrar(doc, item.value, largura).forEach((texto, indice) =>
        doc.text(texto, x, ctx.y + 6.6 + indice * 3.6),
      );
    });
    ctx.y += alturaLinha + 1;
    doc.setDrawColor(tema.linha[0], tema.linha[1], tema.linha[2]);
    doc.setLineWidth(0.2);
    doc.line(MARGEM, ctx.y - 1, MARGEM + UTIL, ctx.y - 1);
  }
  ctx.y += 2.4;
}

export function blocoAviso(ctx: Contexto, titulo: string | undefined, texto: string) {
  const { doc, tema } = ctx;
  definirTexto(doc, 7.8, tema.tintaSuave);
  const linhas = quebrar(doc, texto, UTIL - 9);
  const altura = linhas.length * 3.7 + (titulo ? 4.4 : 0) + 5;
  garantirEspaco(ctx, altura + 2);
  doc.setFillColor(tema.superficie[0], tema.superficie[1], tema.superficie[2]);
  doc.rect(MARGEM, ctx.y, UTIL, altura, "F");
  doc.setFillColor(tema.marca[0], tema.marca[1], tema.marca[2]);
  doc.rect(MARGEM, ctx.y, 1.2, altura, "F");
  let interno = ctx.y + 4.4;
  if (titulo) {
    definirTexto(doc, 8, tema.tinta, "bold");
    doc.text(encurtar(doc, titulo, UTIL - 9), MARGEM + 5, interno);
    interno += 4.4;
  }
  definirTexto(doc, 7.8, tema.tintaSuave);
  linhas.forEach((linha, indice) =>
    doc.text(linha, MARGEM + 5, interno + indice * 3.7),
  );
  ctx.y += altura + 3.4;
}

function textoFonte(source: ReportSource) {
  return [source.label, source.detail].filter(Boolean).join(" · ");
}

export function blocoFonte(ctx: Contexto, source: ReportSource, nota?: string) {
  const { doc, tema } = ctx;
  definirTexto(doc, 7, tema.tintaFraca);
  const texto = [textoFonte(source), source.url, nota]
    .filter(Boolean)
    .join(" · ");
  garantirEspaco(ctx, 6);
  ctx.y += paragrafo(doc, `Fonte: ${texto}`, { x: MARGEM, y: ctx.y + 2.4, largura: UTIL, alturaLinha: 3.3 }) + 3;
}

export function blocoLinks(
  ctx: Contexto,
  itens: ReadonlyArray<{ label: string; url: string }>,
) {
  const { doc, tema } = ctx;
  for (const item of itens) {
    garantirEspaco(ctx, 8);
    definirTexto(doc, 8, tema.tinta);
    doc.text(encurtar(doc, item.label, UTIL), MARGEM, ctx.y + 3);
    ctx.y += 4;
    definirTexto(doc, 7.2, tema.marca);
    doc.textWithLink(encurtar(doc, item.url, UTIL), MARGEM, ctx.y + 2.6, {
      url: item.url,
    });
    ctx.y += 5;
  }
  ctx.y += 1.4;
}

export function blocoImagem(
  ctx: Contexto,
  image: { title: string; dataUrl: string; aspectRatio: number; caption?: string },
) {
  const { doc, tema } = ctx;
  const largura = UTIL;
  const altura = Math.min(
    largura / (image.aspectRatio > 0 ? image.aspectRatio : 1.6),
    ALTURA - TOPO - RODAPE - 30,
  );
  garantirEspaco(ctx, altura + 14);
  definirTexto(doc, 9.5, tema.tinta, "bold");
  doc.text(encurtar(doc, image.title, UTIL), MARGEM, ctx.y + 3.6);
  ctx.y += 6;
  doc.addImage(image.dataUrl, "PNG", MARGEM, ctx.y, largura, altura, undefined, "FAST");
  ctx.y += altura + 2;
  if (image.caption) {
    definirTexto(doc, 7.4, tema.tintaFraca);
    ctx.y += paragrafo(doc, image.caption, { x: MARGEM, y: ctx.y + 2, largura: UTIL, alturaLinha: 3.4 });
  }
  ctx.y += 5;
}

export function blocoGrafico(ctx: Contexto, chart: Parameters<typeof desenharGrafico>[1]) {
  const altura = medirGrafico(ctx.doc, chart, UTIL);
  garantirEspaco(ctx, altura);
  ctx.y += desenharGrafico(ctx.doc, chart, { x: MARGEM, y: ctx.y, largura: UTIL }, ctx.tema);
}

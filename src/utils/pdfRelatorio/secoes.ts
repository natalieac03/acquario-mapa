/**
 * Seções do relatório em PDF.
 *
 * - Um subtítulo NUNCA fica sozinho no pé da página: quando o bloco seguinte é um
 *   gráfico (indivisível e alto), os dois são reservados JUNTOS.
 * - Documento sem narrativa própria (trajetória, crescimento, painéis do mapa):
 *   cartões, imagens, fontes, omissões e uma seção por tabela.
 * - Anexo municipal: a base inteira, página a página, DESLIGADO por padrão. Ligado,
 *   entra depois do relatório analítico, com marcador próprio no topo de cada
 *   página; desligado, o relatório termina na metodologia.
 */
import { medirGrafico } from "../pdfDraw/index.ts";
import type { ReportBlock, ReportDocument, ReportSection, ReportTable } from "../reportModel/index.ts";
import {
  blocoAviso,
  blocoCampos,
  blocoCartoes,
  blocoFonte,
  blocoGrafico,
  blocoImagem,
  blocoLinks,
  blocoLista,
  blocoParagrafo,
  subtitulo,
  tituloSecao,
} from "./blocos.ts";
import { PDF_MAX_ROWS, UTIL, garantirEspaco, noTopo, novaPagina, type Contexto } from "./pagina.ts";
import { desenharTabela } from "./tabela.ts";

type Desenho<K extends ReportBlock["kind"]> = (ctx: Contexto, block: Extract<ReportBlock, { kind: K }>) => void;

const DESENHO_DO_BLOCO: { [K in ReportBlock["kind"]]: Desenho<K> } = {
  subtitulo: (ctx, block) => subtitulo(ctx, block.text),
  paragrafo: (ctx, block) => blocoParagrafo(ctx, block.text, block.tone === "suave"),
  lista: (ctx, block) => blocoLista(ctx, block.items),
  cartoes: (ctx, block) => blocoCartoes(ctx, block.items, block.colunas ?? 2),
  campos: (ctx, block) => blocoCampos(ctx, block.items, block.colunas ?? 2),
  grafico: (ctx, block) => blocoGrafico(ctx, block.chart),
  imagem: (ctx, block) => blocoImagem(ctx, block.image),
  tabela: (ctx, block) => desenharTabela(ctx, block.table, block.maxRows ?? PDF_MAX_ROWS),
  aviso: (ctx, block) => blocoAviso(ctx, block.title, block.text),
  fonte: (ctx, block) => blocoFonte(ctx, block.source, block.note),
  links: (ctx, block) => blocoLinks(ctx, block.items),
};

function desenharBloco(ctx: Contexto, block: ReportBlock) {
  (DESENHO_DO_BLOCO[block.kind] as Desenho<typeof block.kind>)(ctx, block);
}

export function desenharSecao(ctx: Contexto, section: ReportSection) {
  if (section.startsNewPage && !noTopo(ctx)) novaPagina(ctx);
  const inicio = ctx.doc.getNumberOfPages();
  tituloSecao(ctx, section.title, section.subtitle);
  section.blocks.forEach((block, indice) => {
    const proximo = section.blocks[indice + 1];
    if (block.kind === "subtitulo" && proximo?.kind === "grafico") {
      garantirEspaco(ctx, 9 + medirGrafico(ctx.doc, proximo.chart, UTIL));
    }
    desenharBloco(ctx, block);
  });
  if (section.marker) {
    for (let pagina = inicio; pagina <= ctx.doc.getNumberOfPages(); pagina += 1) {
      ctx.marcadores.set(pagina, section.marker);
    }
  }
}

export function secoesPadrao(report: ReportDocument): ReportSection[] {
  const secoes: ReportSection[] = [];
  const capa: ReportBlock[] = [];
  if (report.highlights.length > 0) {
    capa.push({ kind: "cartoes", items: report.highlights, colunas: 2 });
  }
  for (const image of report.images) capa.push({ kind: "imagem", image });
  if (report.tables.length > 0) {
    capa.push({ kind: "subtitulo", text: "Fontes e procedência" });
    for (const table of report.tables) {
      capa.push({ kind: "fonte", source: table.source, note: table.title });
    }
  }
  if (report.omitted.length > 0) {
    capa.push({ kind: "subtitulo", text: "Conjuntos não incluídos" });
    capa.push({
      kind: "lista",
      items: report.omitted.map((item) => `${item.title}: ${item.reason}`),
    });
  }
  if (capa.length > 0) {
    secoes.push({ id: "resumo", title: "Números do recorte", blocks: capa });
  }
  const comLinhas = report.tables.filter((table) => table.rows.length > 0);
  comLinhas.forEach((table, indice) => {
    secoes.push({
      id: `tabela-${table.id}`,
      title: table.title,
      subtitle: table.subtitle,
      startsNewPage: indice === 0,
      blocks: [
        { kind: "tabela", table: { ...table, title: "", subtitle: undefined } },
      ],
    });
  });
  return secoes;
}

export function secaoAnexo(table: ReportTable): ReportSection {
  return {
    id: "anexo-municipal",
    title: "Anexo municipal",
    subtitle:
      "Uma linha por município com voto apurado, do mais votado ao menos votado.",
    marker: "Anexo municipal",
    startsNewPage: true,
    blocks: [
      {
        kind: "paragrafo",
        text: "Esta é a mesma base que a pasta de trabalho em Excel e o CSV entregam — aqui ela vem impressa, para consulta em papel. Para cruzar com outra base, use os arquivos: eles trazem também as colunas técnicas (código IBGE, denominadores) que ficam fora do PDF.",
        tone: "suave",
      },
      {
        kind: "tabela",
        table: { ...table, title: "", subtitle: undefined },
        maxRows: PDF_MAX_ROWS,
      },
    ],
  };
}

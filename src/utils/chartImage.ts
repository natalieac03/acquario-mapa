/**
 * Rasterização de gráficos e mapas para o PDF (o relatório de um pleito não passa por
 * aqui: seus gráficos são vetor em `pdfDraw.ts`). Depende de DOM e canvas.
 * - jsPDF aceita imagem, não SVG, e a aparência vem de CLASSES CSS: o SVG cru sairia
 *   sem a folha de estilo, preto sobre branco. As propriedades computadas são copiadas
 *   para atributos de apresentação no CLONE antes de serializar.
 * - Lista curta de propriedades de propósito: todo o getComputedStyle daria centenas de
 *   atributos por nó e travaria gráficos densos. `fill: none` sobrevive ao clone (linha
 *   sem preenchimento), ao contrário dos demais "none".
 * - `scale` 2× mantém o texto nítido; fundo branco explícito (PNG transparente vira
 *   fundo preto em alguns leitores). Imagem que não decodifica dá null: o relatório sai
 *   sem o gráfico, nunca com um retângulo vazio.
 */
import type { ReportImage } from "./reportModel/index.ts";


const PROPRIEDADES = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-linecap",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "letter-spacing",
] as const;

function copiarEstilos(origem: Element, destino: Element) {
  const computado = window.getComputedStyle(origem);
  const partes: string[] = [];
  for (const propriedade of PROPRIEDADES) {
    const valor = computado.getPropertyValue(propriedade);
    if (valor && valor !== "none" && valor !== "normal") {
      partes.push(`${propriedade}:${valor}`);
    } else if (propriedade === "fill" && valor === "none") {
      partes.push("fill:none");
    }
  }
  if (partes.length > 0) destino.setAttribute("style", partes.join(";"));

  const filhosOrigem = Array.from(origem.children);
  const filhosDestino = Array.from(destino.children);
  filhosOrigem.forEach((filho, indice) => {
    const par = filhosDestino[indice];
    if (par) copiarEstilos(filho, par);
  });
}

export async function svgToReportImage(
  svg: SVGSVGElement,
  input: { title: string; caption?: string; scale?: number },
): Promise<ReportImage | null> {
  if (typeof window === "undefined") return null;
  const viewBox = svg.viewBox.baseVal;
  const largura = viewBox.width || svg.clientWidth || 640;
  const altura = viewBox.height || svg.clientHeight || 360;
  const escala = input.scale ?? 2;

  const clone = svg.cloneNode(true) as SVGSVGElement;
  copiarEstilos(svg, clone);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(largura));
  clone.setAttribute("height", String(altura));
  if (!clone.getAttribute("viewBox")) {
    clone.setAttribute("viewBox", `0 0 ${largura} ${altura}`);
  }

  const markup = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(
    new Blob([markup], { type: "image/svg+xml;charset=utf-8" }),
  );
  try {
    const imagem = await new Promise<HTMLImageElement | null>((resolve) => {
      const elemento = new Image();
      elemento.onload = () => resolve(elemento);
      elemento.onerror = () => resolve(null);
      elemento.src = url;
    });
    if (!imagem) return null;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(largura * escala);
    canvas.height = Math.round(altura * escala);
    const contexto = canvas.getContext("2d");
    if (!contexto) return null;
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    return {
      title: input.title,
      caption: input.caption,
      dataUrl: canvas.toDataURL("image/png"),
      aspectRatio: largura / altura,
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasToReportImage(
  canvas: HTMLCanvasElement,
  input: { title: string; caption?: string },
): ReportImage | null {
  if (canvas.width === 0 || canvas.height === 0) return null;
  return {
    title: input.title,
    caption: input.caption,
    dataUrl: canvas.toDataURL("image/png"),
    aspectRatio: canvas.width / canvas.height,
  };
}

/**
 * Cores das legendas partidárias e a rampa de cinco tons que elas geram no mapa.
 *
 * - Rampa, não cor chapada: o mapa de emendas é coroplético e a cor carrega de
 *   quem é o recorte (matiz) e quanto o município recebeu (saturação). A cor da
 *   legenda é o extremo escuro (faixa 4, sem alteração, para o partido ser
 *   reconhecido onde mais destinou) e clareia até o bege CLARO das outras camadas.
 * - Os pesos de mistura não são lineares: mantêm contraste entre faixas vizinhas
 *   mesmo nas cores escuras (PP, PDT), onde a escala linear achataria os passos.
 * - PMDB/MDB, PPS/CIDADANIA, PRB/REPUBLICANOS e SD/SOLIDARIEDADE são o mesmo
 *   partido em épocas diferentes (as emendas cobrem 2010–2026) e têm a MESMA cor
 *   de propósito; a soma segue separada, como o TSE registra.
 * - CINZA_SEM_LEGENDA é para categorias que não são legenda, nunca de partido.
 */
export const CORES_PARTIDOS: Record<string, string> = {
  PSDB: "#0057B8",
  PP: "#1E3A8A",
  PT: "#D71920",
  PSD: "#00A6A6",
  PMDB: "#00843D",
  MDB: "#00843D",
  DEM: "#65A30D",
  PTB: "#4338CA",
  PDT: "#991B1B",
  SOLIDARIEDADE: "#F97316",
  SD: "#F97316",
  PR: "#2563EB",
  PL: "#2563EB",
  PPS: "#A16207",
  CIDADANIA: "#A16207",
  PSL: "#D69E00",
  PSB: "#F04E23",
  REPUBLICANOS: "#0891B2",
  PRB: "#0891B2",
  PRP: "#9333EA",
  OUTROS: "#6B7280",
};

export const CINZA_SEM_LEGENDA = "#A9A09A";

export function corDoPartido(partido: string | null | undefined): string {
  if (!partido) return CORES_PARTIDOS.OUTROS;
  const chave = partido.trim().toUpperCase();
  return CORES_PARTIDOS[chave] ?? CORES_PARTIDOS.OUTROS;
}

function hexParaRgb(hex: string): [number, number, number] {
  const limpo = hex.replace("#", "");
  const cheio =
    limpo.length === 3
      ? limpo
          .split("")
          .map((c) => c + c)
          .join("")
      : limpo;
  return [
    Number.parseInt(cheio.slice(0, 2), 16),
    Number.parseInt(cheio.slice(2, 4), 16),
    Number.parseInt(cheio.slice(4, 6), 16),
  ];
}

function rgbParaHex(r: number, g: number, b: number): string {
  const par = (valor: number) =>
    Math.max(0, Math.min(255, Math.round(valor)))
      .toString(16)
      .padStart(2, "0");
  return `#${par(r)}${par(g)}${par(b)}`;
}

const CLARO: [number, number, number] = [244, 238, 233];

export function rampaDoPartido(partido: string | null | undefined): string[] {
  const [r, g, b] = hexParaRgb(corDoPartido(partido));
  return [0.82, 0.62, 0.4, 0.2, 0].map((mistura) =>
    rgbParaHex(
      r + (CLARO[0] - r) * mistura,
      g + (CLARO[1] - g) * mistura,
      b + (CLARO[2] - b) * mistura,
    ),
  );
}

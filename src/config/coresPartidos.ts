/**
 * Cores das legendas partidárias e a rampa que elas geram no mapa.
 *
 * POR QUE UMA RAMPA, E NÃO A COR CHAPADA
 * --------------------------------------
 * O mapa de emendas é um coroplético: a cor precisa carregar DUAS
 * informações ao mesmo tempo — de quem é o recorte (a legenda) e quanto o
 * município recebeu (a intensidade). Pintar tudo com a cor sólida do partido
 * perderia a segunda, e é justamente a que faz o mapa valer alguma coisa.
 *
 * Então a cor da legenda vira o extremo escuro de uma rampa de cinco passos,
 * clareada em direção a um bege quase branco. Quem olha reconhece o partido
 * pelo matiz e lê o volume pela saturação — a mesma gramática das outras
 * camadas, só que tingida.
 *
 * SOBRE OS PARES DE SIGLAS
 * ------------------------
 * PMDB/MDB, PPS/CIDADANIA, PRB/REPUBLICANOS e SD/SOLIDARIEDADE são o mesmo
 * partido em momentos diferentes da história. Como as emendas cobrem
 * 2010–2026, as duas grafias aparecem no mesmo recorte e recebem a MESMA
 * cor de propósito: são a mesma força política, e pintá-las de cores
 * diferentes sugeriria uma divisão que não existe. (A soma continua
 * separada, porque o dado do TSE as registra separadamente — juntar seria
 * inventar.)
 */

export const CORES_PARTIDOS: Record<string, string> = {
  PSDB: "#0057B8", // azul
  PP: "#1E3A8A", // azul-marinho
  PT: "#D71920", // vermelho
  PSD: "#00A6A6", // turquesa
  PMDB: "#00843D", // verde
  MDB: "#00843D",
  DEM: "#65A30D", // verde-limão escuro
  PTB: "#4338CA", // índigo
  PDT: "#991B1B", // vinho
  SOLIDARIEDADE: "#F97316", // laranja
  SD: "#F97316",
  PR: "#2563EB", // azul-real
  PL: "#2563EB",
  PPS: "#A16207", // mostarda
  CIDADANIA: "#A16207",
  PSL: "#D69E00", // dourado
  PSB: "#F04E23", // coral
  REPUBLICANOS: "#0891B2", // azul-ciano
  PRB: "#0891B2",
  PRP: "#9333EA", // violeta
  OUTROS: "#6B7280", // cinza
};

/** Categorias que não são legenda; cinza neutro, nunca cor de partido. */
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

/** Base do clareamento: o mesmo bege das outras camadas, para não destoar. */
const CLARO: [number, number, number] = [244, 238, 233];

/**
 * Cinco tons, do mais claro (faixa 0) ao mais escuro (faixa 4).
 *
 * A faixa 4 é a cor da legenda sem alteração — para o partido ser
 * reconhecível de imediato nos municípios onde ele mais destinou, que é onde
 * o olho vai primeiro.
 */
export function rampaDoPartido(partido: string | null | undefined): string[] {
  const [r, g, b] = hexParaRgb(corDoPartido(partido));
  // Pesos escolhidos para manter contraste legível entre faixas vizinhas
  // mesmo nas cores já escuras (PP, PDT), onde uma escala linear achataria
  // os dois primeiros passos.
  return [0.82, 0.62, 0.4, 0.2, 0].map((mistura) =>
    rgbParaHex(
      r + (CLARO[0] - r) * mistura,
      g + (CLARO[1] - g) * mistura,
      b + (CLARO[2] - b) * mistura,
    ),
  );
}

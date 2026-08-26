import { CINZA_SEM_LEGENDA, corDoPartido } from "../../config/coresPartidos";

/**
 * Rosca de composição, em SVG puro.
 *
 * Extraída da aba de Emendas para que a janela do menu ☰ use exatamente a
 * mesma peça: duas implementações da mesma rosca divergiriam na primeira
 * mudança de regra (o tratamento das categorias sem legenda, por exemplo),
 * e aí o mapa e a janela contariam histórias diferentes sobre o mesmo dado.
 *
 * Genérica por `corDe`: a composição por PARTIDO usa a paleta partidária, a
 * por MUNICÍPIO ou por PARLAMENTAR usa uma rampa neutra — pintar município
 * com cor de legenda sugeriria uma filiação que o dado não afirma.
 */

const MOEDA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

export type FatiaRosca = {
  chave: string;
  rotulo: string;
  valor: number;
  /** Cinza fixo e sem clique: categorias que não são uma legenda. */
  neutra?: boolean;
};

/** Rampa neutra para composições que não são partidárias. */
const NEUTRAS = ["#1f4d3d", "#2f7a5e", "#5aa989", "#93c9b3", "#c9e2d7", "#e6efe9"];

export function RoscaComposicao({
  fatias,
  colorirPorPartido = false,
  maximoNaLegenda = 8,
  aoSelecionar,
}: {
  fatias: FatiaRosca[];
  colorirPorPartido?: boolean;
  maximoNaLegenda?: number;
  aoSelecionar?: (chave: string) => void;
}) {
  const total = fatias.reduce((soma, item) => soma + Number(item.valor), 0);
  if (!total || fatias.length === 0) return null;

  const corDe = (fatia: FatiaRosca, indice: number) => {
    if (fatia.neutra) return CINZA_SEM_LEGENDA;
    if (colorirPorPartido) return corDoPartido(fatia.chave);
    return NEUTRAS[indice % NEUTRAS.length];
  };

  const raio = 52;
  const circunferencia = 2 * Math.PI * raio;
  let acumulado = 0;

  return (
    <div className="emendas-rosca">
      <svg viewBox="0 0 140 140" role="img" aria-label="Composição">
        <g transform="translate(70 70) rotate(-90)">
          {fatias.map((fatia, indice) => {
            const fracao = Number(fatia.valor) / total;
            const traco = fracao * circunferencia;
            const deslocamento = -acumulado * circunferencia;
            acumulado += fracao;
            const clicavel = Boolean(aoSelecionar) && !fatia.neutra;
            return (
              <circle
                key={fatia.chave}
                r={raio}
                fill="none"
                strokeWidth={20}
                stroke={corDe(fatia, indice)}
                strokeDasharray={`${traco} ${circunferencia - traco}`}
                strokeDashoffset={deslocamento}
                className={clicavel ? "emendas-rosca__fatia" : undefined}
                onClick={clicavel ? () => aoSelecionar?.(fatia.chave) : undefined}
              >
                <title>{`${fatia.rotulo}: ${MOEDA.format(Number(fatia.valor))} (${(
                  100 * fracao
                ).toFixed(1)}%)`}</title>
              </circle>
            );
          })}
        </g>
        <text x="70" y="66" className="emendas-rosca__total">
          {MOEDA.format(total)}
        </text>
        <text x="70" y="82" className="emendas-rosca__rotulo">
          no recorte
        </text>
      </svg>

      <ol className="emendas-rosca__legenda">
        {fatias.slice(0, maximoNaLegenda).map((fatia, indice) => (
          <li key={fatia.chave}>
            <button
              type="button"
              disabled={!aoSelecionar || fatia.neutra}
              onClick={() => aoSelecionar?.(fatia.chave)}
            >
              <span
                className="emendas-rosca__marca"
                style={{ backgroundColor: corDe(fatia, indice) }}
                aria-hidden
              />
              <span className="emendas-rosca__nome">{fatia.rotulo}</span>
              <span className="emendas-rosca__pct">
                {((100 * Number(fatia.valor)) / total).toFixed(1)}%
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

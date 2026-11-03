/**
 * Peças comuns da aba de emendas (controles do painel e legenda que flutua no mapa).
 * Compartilham o contrato: os dois leem o MESMO controller, então recorte escolhido
 * aqui e faixas mostradas lá não divergem. A janela do menu ☰ é o lugar dos números
 * finos; esta aba só decide O QUE o mapa pinta.
 *
 * RoscaPartidos: SVG puro, sem biblioteca de gráfico (são ~20 arcos; recharts
 * engordaria o chunk da aba). O buraco no meio abriga o total: a campanha lê
 * "quanto" antes de "de quem". As duas categorias sem legenda entram em cinza:
 * uma composição só com partidos somaria 50% e pareceria 100%.
 */
import { CINZA_SEM_LEGENDA } from "../../../config/coresPartidos";
import { corDoPartido } from "../../../config/coresPartidos";
import type { EmendaPartido } from "../../../hooks/useEmendas";
import { SEM_LEGENDA } from "../../../hooks/useEmendas";
import { rotularPartido } from "../../../hooks/useEmendas";

export const MOEDA_COMPACTA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

export function RoscaPartidos({
  fatias,
  total,
  aoSelecionar,
}: {
  fatias: EmendaPartido[];
  total: number;
  aoSelecionar: (partido: string) => void;
}) {
  if (!total || fatias.length === 0) return null;

  const raio = 52;
  const espessura = 20;
  const circunferencia = 2 * Math.PI * raio;
  let acumulado = 0;

  return (
    <div className="emendas-rosca">
      <svg viewBox="0 0 140 140" role="img" aria-label="Composição por partido">
        <g transform="translate(70 70) rotate(-90)">
          {fatias.map((item) => {
            const fracao = Number(item.valor_emendas) / total;
            const traco = fracao * circunferencia;
            const deslocamento = -acumulado * circunferencia;
            acumulado += fracao;
            return (
              <circle
                key={item.partido}
                r={raio}
                fill="none"
                strokeWidth={espessura}
                stroke={
                  SEM_LEGENDA.has(item.partido)
                    ? CINZA_SEM_LEGENDA
                    : corDoPartido(item.partido)
                }
                strokeDasharray={`${traco} ${circunferencia - traco}`}
                strokeDashoffset={deslocamento}
                className="emendas-rosca__fatia"
                onClick={() =>
                  !SEM_LEGENDA.has(item.partido) && aoSelecionar(item.partido)
                }
              >
                <title>{`${rotularPartido(item.partido)}: ${MOEDA_COMPACTA.format(
                  Number(item.valor_emendas),
                )} (${(100 * fracao).toFixed(1)}%)`}</title>
              </circle>
            );
          })}
        </g>
        <text x="70" y="66" className="emendas-rosca__total">
          {MOEDA_COMPACTA.format(total)}
        </text>
        <text x="70" y="82" className="emendas-rosca__rotulo">
          no recorte
        </text>
      </svg>

      <ol className="emendas-rosca__legenda">
        {fatias.slice(0, 8).map((item) => (
          <li key={item.partido}>
            <button
              type="button"
              onClick={() =>
                !SEM_LEGENDA.has(item.partido) && aoSelecionar(item.partido)
              }
              disabled={SEM_LEGENDA.has(item.partido)}
            >
              <span
                className="emendas-rosca__marca"
                style={{
                  backgroundColor: SEM_LEGENDA.has(item.partido)
                    ? CINZA_SEM_LEGENDA
                    : corDoPartido(item.partido),
                }}
                aria-hidden
              />
              <span className="emendas-rosca__nome">
                {rotularPartido(item.partido)}
              </span>
              <span className="emendas-rosca__pct">
                {((100 * Number(item.valor_emendas)) / total).toFixed(1)}%
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

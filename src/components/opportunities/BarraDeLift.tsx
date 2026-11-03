/**
 * Barra do lift, ancorada em 1,00 ("exatamente na média do estado"): cresce do
 * centro para cada lado, para 0,90 e 1,10 não parecerem iguais como numa barra
 * que cresce da esquerda. Escala 0–2; acima disso satura, para um outlier não
 * achatar os outros.
 */
import { classe } from "./comum.ts";

export function BarraDeLift({ lift }: { lift: number | null }) {
  if (lift === null || !Number.isFinite(lift)) {
    return <div className={classe("lift-bar lift-bar--vazia")} aria-hidden />;
  }
  const desvio = Math.min(Math.abs(lift - 1), 1);
  const largura = desvio * 50;
  const acima = lift >= 1;
  return (
    <div className={classe("lift-bar")} aria-hidden>
      <span
        className={classe(acima ? "lift-bar__fill is-acima" : "lift-bar__fill is-abaixo")}
        style={
          acima
            ? { left: "50%", width: `${largura}%` }
            : { right: "50%", width: `${largura}%` }
        }
      />
      <span className={classe("lift-bar__centro")} />
    </div>
  );
}

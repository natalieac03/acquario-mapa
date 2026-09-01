import { Info } from "lucide-react";
import { useId } from "react";

/**
 * Tooltip acessível: um botão com o "i" e um balão que aparece ao passar o
 * mouse ou ao focar pelo teclado. O texto vive no DOM (aria-describedby), e
 * não só no `title`, para o leitor de tela e o toque no celular alcançarem.
 */
export function Dica({ texto, rotulo }: { texto: string; rotulo?: string }) {
  const id = useId();
  return (
    <span className="emendas-dica">
      <button
        type="button"
        className="emendas-dica__gatilho"
        aria-describedby={id}
        aria-label={rotulo ? `Sobre ${rotulo}` : "Como este número é calculado"}
      >
        <Info size={13} aria-hidden />
      </button>
      <span role="tooltip" id={id} className="emendas-dica__balao">
        {texto}
      </span>
    </span>
  );
}

/** Cabeçalho da janela de emendas, com o botão de fechar. */
import { Landmark, X } from "lucide-react";
import { classe } from "../comumDaJanela.ts";
import type { VisaoDaJanela } from "../EmendasWindow.tsx";

export function CabecalhoDaJanela({ visao }: { visao: VisaoDaJanela }) {
  const { onClose, resumo } = visao;
  return (
    <>
        <header className={classe("stats-window__header")}>
          <div className={classe("stats-window__title")}>
            <Landmark size={18} aria-hidden />
            <div>
              <strong>Emendas parlamentares</strong>
              <span>
                {resumo?.primeiro_ano && resumo?.ultimo_ano
                  ? `Transferegov · ${resumo.primeiro_ano} a ${resumo.ultimo_ano}`
                  : "Transferegov"}
              </span>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X size={18} aria-hidden />
          </button>
        </header>
    </>
  );
}

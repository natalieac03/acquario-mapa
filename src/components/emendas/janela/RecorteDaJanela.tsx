/** Alternância entre o recorte estadual e o do município selecionado, na janela. */
import { classe } from "../comumDaJanela.ts";
import type { VisaoDaJanela } from "../EmendasWindow.tsx";

export function RecorteDaJanela({ visao }: { visao: VisaoDaJanela }) {
  const { municipioIbge, municipioNome, recorteMunicipal, setRecorteMunicipal, erro } = visao;
  return (
    <>
        {municipioIbge && !erro && (
          <div className={classe("emendas-recorte")}>
            <button
              type="button"
              className={classe(recorteMunicipal ? "is-active" : "")}
              onClick={() => setRecorteMunicipal(true)}
            >
              {municipioNome ?? "Município selecionado"}
            </button>
            <button
              type="button"
              className={classe(recorteMunicipal ? "" : "is-active")}
              onClick={() => setRecorteMunicipal(false)}
            >
              Estado inteiro
            </button>
          </div>
        )}
    </>
  );
}

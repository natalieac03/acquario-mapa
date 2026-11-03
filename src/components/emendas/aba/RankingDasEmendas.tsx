/** Ranking dos municípios que mais receberam, na aba de emendas (clique seleciona). */
import { ELECTORATE_COLORS } from "../../../utils/electorate";
import { MOEDA_COMPACTA } from "./comum.tsx";
import type { VisaoDaAba } from "../../EmendasTab.tsx";

export function RankingDasEmendas({ visao }: { visao: VisaoDaAba }) {
  const { onSelectMunicipality, model, carregando, erro, ranking } = visao;
  return (
    <>
        {!erro && !carregando && model.municipios > 0 && (
          <h4 className="emendas-aba__secao-titulo">
            Ranking · {model.municipios} municípios
          </h4>
        )}
        <ol className="emendas-aba__ranking">
          {ranking.map((item, indice) => (
            <li key={item.id}>
              <button type="button" onClick={() => onSelectMunicipality(item.id)}>
                <span className="emendas-aba__posicao">{indice + 1}</span>
                <span
                  className="emendas-aba__cor"
                  style={{
                    backgroundColor: (model.paleta ?? ELECTORATE_COLORS)[item.band],
                  }}
                  aria-hidden
                />
                <span className="emendas-aba__nome">{item.municipio}</span>
                <span className="emendas-aba__valor">
                  {MOEDA_COMPACTA.format(item.value)}
                </span>
              </button>
            </li>
          ))}
        </ol>
    </>
  );
}

/** Lista de resultados da busca territorial (municípios, CEP e Places), como listbox. */
import { AlertCircle, Building2, Hash, LoaderCircle, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { formatInteger } from "../../utils/electorate";
import { formatCep, getCepDigits } from "../../utils/search";
import { getPlaceSubtitle, getPlaceTitle, getPredictionKindLabel, type ResultItem } from "./tipos.ts";
import type { BuscaTerritorial } from "./useBuscaTerritorial.ts";

type Conteudo = { icone: ReactNode; titulo: ReactNode; detalhe: ReactNode; tipo: string };

function conteudoDoItem(item: ResultItem): Conteudo {
  if (item.type === "municipality") {
    return {
      icone: <Building2 size={17} />,
      titulo: item.municipality.name,
      detalhe: <>{formatInteger(item.municipality.electorate)} eleitores</>,
      tipo: "Município",
    };
  }
  if (item.type === "cep") {
    return {
      icone: <Hash size={17} />,
      titulo: <>Consultar {formatCep(item.digits)}</>,
      detalhe: "Localizar o CEP e associar ao município",
      tipo: "CEP",
    };
  }
  return {
    icone: <MapPin size={17} />,
    titulo: getPlaceTitle(item.prediction),
    detalhe: getPlaceSubtitle(item.prediction),
    tipo: getPredictionKindLabel(item.prediction),
  };
}

function ItemDoResultado({ item, index, busca }: { item: ResultItem; index: number; busca: BuscaTerritorial }) {
  const selected = index === busca.activeIndex;
  const { icone, titulo, detalhe, tipo } = conteudoDoItem(item);
  return (
    <button
      id={`territorial-result-${index}`}
      className={`search-result ${selected ? "search-result--active" : ""}`}
      type="button"
      role="option"
      aria-selected={selected}
      onMouseEnter={() => busca.setActiveIndex(index)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => busca.selectResult(item)}
    >
      <span className="search-result-icon">{icone}</span>
      <span className="search-result-copy">
        <strong>{titulo}</strong>
        <small>{detalhe}</small>
      </span>
      <span className="search-result-kind">{tipo}</span>
    </button>
  );
}

export function ResultadosDaBusca({ busca }: { busca: BuscaTerritorial }) {
  const { placesStatus, placePredictions } = busca.previsoes;
  return (
    <div id="territorial-search-results" className="search-results" role="listbox" aria-label="Resultados da busca">
      {busca.resultItems.map((item, index) => (
        <ItemDoResultado key={item.key} item={item} index={index} busca={busca} />
      ))}

      {placesStatus === "loading" && (
        <div className="search-state" role="status">
          <LoaderCircle className="spin" size={17} />
          Buscando endereços no Google…
        </div>
      )}

      {placesStatus === "error" && (
        <div className="search-state search-state--error" role="alert">
          <AlertCircle size={17} />
          <span>Busca por endereço indisponível. Confira a Places API (New).</span>
        </div>
      )}

      {busca.cepQuery && !busca.completeCep && (
        <div className="search-state" role="status">
          <Hash size={17} />
          Digite os 8 números do CEP ({getCepDigits(busca.query).length}/8).
        </div>
      )}

      {placesStatus === "ready" && placePredictions.length === 0 && (
        <div className="search-state" role="status">
          <MapPin size={17} />
          Nenhum endereço encontrado para esta busca.
        </div>
      )}
    </div>
  );
}

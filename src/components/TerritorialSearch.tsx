/**
 * Busca territorial (municípios, CEP e Google Places). Setas percorrem a lista
 * (circular), Enter pesquisa, Esc fecha.
 */
import { LoaderCircle, Navigation, Search, X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { ResultadosDaBusca } from "./buscaTerritorial/ResultadosDaBusca.tsx";
import { RetornoDaBusca } from "./buscaTerritorial/RetornoDaBusca.tsx";
import { type BuscaTerritorial, type PropsDaBusca, useBuscaTerritorial } from "./buscaTerritorial/useBuscaTerritorial.ts";

function teclado(busca: BuscaTerritorial) {
  const total = busca.resultItems.length;
  return (event: KeyboardEvent<HTMLInputElement>) => {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && total > 0) {
      event.preventDefault();
      busca.setOpen(true);
      busca.setActiveIndex((current) =>
        event.key === "ArrowDown" ? (current + 1) % total : current <= 0 ? total - 1 : current - 1,
      );
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      busca.submitSearch();
      return;
    }
    if (event.key === "Escape") busca.setOpen(false);
  };
}

function CampoDaBusca({ busca, disabled, onClear }: { busca: BuscaTerritorial; disabled: boolean; onClear: () => void }) {
  const { query, activeIndex, busy } = busca;
  return (
    <form
      className="search-form"
      onSubmit={(event) => {
        event.preventDefault();
        busca.submitSearch();
      }}
    >
      <Search className="search-leading-icon" size={19} aria-hidden="true" />
      <label className="sr-only" htmlFor="territorial-search-input">
        Buscar município, CEP, bairro ou endereço
      </label>
      <input
        id="territorial-search-input"
        type="search"
        value={query}
        disabled={disabled}
        placeholder="Município, CEP, bairro ou endereço…"
        autoComplete="off"
        spellCheck="false"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={busca.showDropdown}
        aria-controls="territorial-search-results"
        aria-activedescendant={activeIndex >= 0 ? `territorial-result-${activeIndex}` : undefined}
        onChange={(event) => {
          if (busca.selectedLocation) onClear();
          busca.setQuery(event.target.value);
          busca.setOpen(true);
          busca.setFeedback(null);
          busca.setSelectedLocation(null);
        }}
        onFocus={() => busca.setOpen(true)}
        onKeyDown={teclado(busca)}
      />

      {query && (
        <button className="search-clear" type="button" onClick={busca.clearSearch} aria-label="Limpar busca">
          <X size={17} />
        </button>
      )}

      <button className="search-submit" type="submit" disabled={disabled || busy} aria-label="Pesquisar">
        {busy ? <LoaderCircle className="spin" size={18} /> : <Navigation size={18} />}
      </button>
    </form>
  );
}

export function TerritorialSearch(props: PropsDaBusca) {
  const busca = useBuscaTerritorial(props);
  return (
    <section
      className="territorial-search"
      aria-label="Busca territorial"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) busca.setOpen(false);
      }}
    >
      <CampoDaBusca busca={busca} disabled={props.disabled} onClear={props.onClear} />
      {busca.showDropdown && <ResultadosDaBusca busca={busca} />}
      <RetornoDaBusca busca={busca} />
    </section>
  );
}

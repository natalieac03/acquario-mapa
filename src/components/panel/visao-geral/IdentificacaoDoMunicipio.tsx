/** Identificação do município aberto: nome e botão de salvar. */
import { Bookmark, BookmarkCheck } from "lucide-react";
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function IdentificacaoDoMunicipio({ visao }: { visao: VisaoDoPerfil }) {
  const { selected, isFavorite, onToggleFavorite } = visao;
  return (
    <>
        <span className="panel-eyebrow">Município selecionado</span>
        <div className="panel-title-row">
          <div>
            <h2>{selected.name}</h2>
            <p className="municipality-code">Código IBGE: {selected.id}</p>
          </div>
          <button
            className={`favorite-button ${isFavorite ? "favorite-button--active" : ""}`}
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={isFavorite}
            aria-label={
              isFavorite
                ? `Remover ${selected.name} dos favoritos`
                : `Salvar ${selected.name} nos favoritos`
            }
            title={isFavorite ? "Remover dos salvos" : "Salvar município"}
          >
            {isFavorite ? <BookmarkCheck size={19} /> : <Bookmark size={19} />}
          </button>
        </div>
    </>
  );
}

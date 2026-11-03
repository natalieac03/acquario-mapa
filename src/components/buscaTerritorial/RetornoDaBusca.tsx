/**
 * Retorno da busca: a mensagem da última ação e, depois de um sucesso com local, o
 * cartão do local escolhido.
 */
import { AlertCircle, CheckCircle2, Hash, LoaderCircle, MapPin } from "lucide-react";
import { getLocationKindLabel } from "./tipos.ts";
import type { BuscaTerritorial } from "./useBuscaTerritorial.ts";

function IconeDoRetorno({ tom, busy }: { tom: "success" | "error" | "info"; busy: boolean }) {
  if (tom === "success") return <CheckCircle2 size={15} />;
  if (tom === "error") return <AlertCircle size={15} />;
  return <LoaderCircle className={busy ? "spin" : ""} size={15} />;
}

export function RetornoDaBusca({ busca }: { busca: BuscaTerritorial }) {
  const { feedback, selectedLocation, busy } = busca;
  return (
    <>
      {feedback && (
        <div
          className={`search-feedback search-feedback--${feedback.tone}`}
          role={feedback.tone === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          <IconeDoRetorno tom={feedback.tone} busy={busy} />
          <span>{feedback.message}</span>
          {feedback.tone === "success" && <small>Dados eleitorais exibidos no nível municipal.</small>}
        </div>
      )}

      {selectedLocation && feedback?.tone === "success" && (
        <div className="selected-location-card" role="status">
          <span className="selected-location-icon">
            {selectedLocation.kind === "cep" ? <Hash size={16} /> : <MapPin size={16} />}
          </span>
          <div className="selected-location-copy">
            <small>{getLocationKindLabel(selectedLocation.kind)} selecionado</small>
            <strong>{selectedLocation.title}</strong>
            <span>{selectedLocation.address}</span>
            <em>
              Município: {selectedLocation.municipalityName} · indicadores TSE
              continuam municipais
            </em>
          </div>
        </div>
      )}
    </>
  );
}

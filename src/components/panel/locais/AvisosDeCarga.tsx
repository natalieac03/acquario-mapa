/** Avisos de carga da camada de locais: carregando, locais ausentes e votos do pleito ausentes. */
import { LoaderCircle, TriangleAlert } from "lucide-react";
import type { PollingDataStatus, PollingPlacesMetadata } from "../../../types/pollingPlaces";
import { STATE_UF } from "../../../utils/state";
import { PENDING_DATA_MESSAGE, type LeituraDaCamada } from "./leitura.ts";

export function AvisosDeCarga({
  leitura,
  placesStatus,
  placesMetadata,
}: {
  leitura: LeituraDaCamada;
  placesStatus: PollingDataStatus;
  placesMetadata: PollingPlacesMetadata | null;
}) {
  return (
    <>
      {leitura.loading && (
        <div className="registration-mode" role="status" aria-live="polite">
          <LoaderCircle className="spin" size={15} />
          <span>
            {placesStatus === "loading"
              ? "Carregando locais de votação…"
              : "Carregando votos deste pleito…"}{" "}
            Os arquivos são baixados sob demanda, só na primeira vez.
          </span>
        </div>
      )}

      {leitura.placesMissing && (
        <div className="registration-mode" role="alert">
          <TriangleAlert size={15} />
          <span>
            {PENDING_DATA_MESSAGE}. A camada fica desabilitada até que
            <code> src/data/polling/places-{STATE_UF}.json</code> tenha locais.
            {placesMetadata?.note ? ` ${placesMetadata.note}` : ""}
          </span>
        </div>
      )}

      {leitura.votesMissing && (
        <div className="registration-mode" role="alert">
          <TriangleAlert size={15} />
          <span>
            Locais carregados, mas o arquivo de votos por sigla deste pleito do
            espectro ainda não existe. Escolha outro pleito ou rode
            scripts/process_tse_sections.py.
            {leitura.isCandidate
              ? " A medida de votos da candidata não depende desse arquivo e continua valendo; o índice e o percentual por sigla é que ficam sem dado."
              : ""}
          </span>
        </div>
      )}
    </>
  );
}

/** Contexto do local pesquisado na busca territorial (bairro e CEP). */
import { LocateFixed } from "lucide-react";
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function LocalBuscado({ visao }: { visao: VisaoDoPerfil }) {
  const { territorialLocation } = visao;
  return (
    <>
        {territorialLocation && (
          <section className="territorial-context" aria-label="Local pesquisado">
            <div className="territorial-context-heading">
              <LocateFixed size={16} />
              <div>
                <span>
                  {territorialLocation.kind === "cep"
                    ? "CEP selecionado"
                    : territorialLocation.kind === "neighborhood"
                      ? "Bairro selecionado"
                      : territorialLocation.kind === "address"
                        ? "Endereço selecionado"
                        : "Lugar selecionado"}
                </span>
                <strong>{territorialLocation.title}</strong>
              </div>
            </div>
            <p>{territorialLocation.address}</p>
            <div className="territorial-context-tags">
              {territorialLocation.neighborhood && (
                <span>Bairro: {territorialLocation.neighborhood}</span>
              )}
              {territorialLocation.cep && (
                <span>CEP: {territorialLocation.cep}</span>
              )}
            </div>
            <small>
              O local foi preservado no mapa. Os números abaixo continuam
              agregados para {territorialLocation.municipalityName}.
            </small>
          </section>
        )}
    </>
  );
}

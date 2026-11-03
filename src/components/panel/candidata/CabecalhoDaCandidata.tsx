/**
 * Título da aba da candidata e a descrição do que a trajetória nominal mostra.
 */
import { CANDIDATA } from "../../../config/campanha.ts";
import { dataset } from "./comum.ts";

export function CabecalhoDaCandidata() {
  return (
    <>
        <div className="workspace-view-header">
          <div>
            <span className="panel-eyebrow">Trajetória nominal</span>
            <h2>{dataset.metadata.nomeConsultado ?? CANDIDATA.nomeCompleto}</h2>
          </div>
        </div>

        <p className="workspace-description">
          Voto nominal da candidata separado do voto do partido, eleição por
          eleição, com recorte municipal — e por bairro da capital quando o TSE
          publica o cadastro de locais do ano.
        </p>
    </>
  );
}

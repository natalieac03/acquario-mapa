/** Limites da leitura do espectro: ressalvas do registro, onda do survey aplicada ao pleito e o artigo da fonte. */
import { ExternalLink, ShieldAlert } from "lucide-react";
import { formatInteger } from "../../../utils/electorate";
import type { VisaoDoEspectro } from "./visao.ts";

export function LimitesDaLeitura({ visao }: { visao: VisaoDoEspectro }) {
  const { registry, model } = visao;
  return (
    <>
        <section className="insight-section" aria-label="Limites desta leitura">
          <div className="section-heading-inline">
            <ShieldAlert size={14} />
            <strong>Limites desta leitura</strong>
          </div>
          <div className="insight-list">
            {registry.metadata.limitations.map((limitation) => (
              <div key={limitation}>
                <strong>{limitation}</strong>
              </div>
            ))}
          </div>
          <small className="registration-metric-help">
            Onda aplicada a este pleito: {model.wave.year} ·{" "}
            {formatInteger(model.wave.respondents)} respondentes ·{" "}
            {model.wave.institution}.
          </small>
          <small className="registration-metric-help">
            {model.wave.citation}
          </small>
        </section>

        <a
          className="analysis-source"
          href={model.wave.url}
          target="_blank"
          rel="noreferrer"
        >
          <span>Artigo da onda {model.wave.year} do survey</span>
          <strong>DOI {model.wave.doi}</strong>
          <ExternalLink size={13} />
        </a>

        <p className="comparison-note analysis-note">
          O índice descreve como os votos já apurados se distribuíram entre
          partidos com nota. Não é intenção de voto, projeção nem pesquisa
          eleitoral, e não mede a posição de eleitores individuais.
        </p>
    </>
  );
}

/**
 * Cartões de resumo do recorte da camada de locais e os blocos do espectro.
 *
 * - Em pleito municipal sem filtro de cidade, o total da candidata é todo da cidade
 *   disputada: o cartão leva o nome dessa cidade, não o do estado, que enganaria.
 * - Blocos são leitura do espectro: ficam fora das medidas de percentual e de voto dela.
 */
import { SlidersHorizontal } from "lucide-react";
import type { PollingModel } from "../../../types/pollingPlaces";
import type { PartySpectrumRegistry } from "../../../types/spectrum";
import { formatDecimal, formatInteger, formatPercent } from "../../../utils/electorate";
import { formatPollingValue } from "../../../utils/pollingPlaces/index.ts";
import { describeSpectrumIndex, SPECTRUM_BLOCK_LABELS, SPECTRUM_BLOCKS } from "../../../utils/spectrum/index.ts";
import type { LeituraDaCamada } from "./leitura.ts";

function CartoesDaCandidata({ model, leitura }: { model: PollingModel; leitura: LeituraDaCamada }) {
  return (
    <>
      <div>
        <span>
          {leitura.candidateName || "Candidata"} em{" "}
          {model.candidate?.municipal && !model.municipalityId
            ? model.candidate.scopeLabel
            : leitura.scopeName}
        </span>
        <strong>
          {model.summary.candidateVotes === null
            ? "Fora da disputa"
            : formatInteger(model.summary.candidateVotes)}
        </strong>
        <small>
          {model.summary.candidateVotes === null
            ? `ela disputou apenas em ${model.candidate?.scopeLabel ?? "outra cidade"}`
            : `votos nominais dela nos locais do recorte · ${model.contestLabel}`}
        </small>
      </div>
      <div>
        <span>Por 1.000 eleitores</span>
        <strong>
          {model.summary.candidateVotesPerThousand === null
            ? "Sem eleitorado"
            : formatDecimal(model.summary.candidateVotesPerThousand)}
        </strong>
        <small>
          voto dela por 1.000 eleitores do recorte ·{" "}
          {formatInteger(model.summary.candidateUnitsWithVotes)}{" "}
          {model.viewMode === "neighborhoods" ? "bairros" : "locais"} com
          voto dela
        </small>
      </div>
    </>
  );
}

function CartoesDaSigla({ model, leitura }: { model: PollingModel; leitura: LeituraDaCamada }) {
  return (
    <>
      <div>
        <span>
          {model.partyCode ? `${model.partyCode} em` : "Sigla em"}{" "}
          {leitura.scopeName}
        </span>
        <strong>
          {formatPollingValue(model.metric, model.summary.partySharePct)}
        </strong>
        <small>sobre os votos apurados do recorte</small>
      </div>
      <div>
        <span>
          Votos {model.partyCode ? `do ${model.partyCode}` : "da sigla"}
        </span>
        <strong>{formatInteger(model.summary.partyVotes)}</strong>
        <small>
          de {formatInteger(model.summary.totalVotes)} votos apurados nos
          locais do recorte
        </small>
      </div>
    </>
  );
}

function CartoesDoIndice({ model, leitura }: { model: PollingModel; leitura: LeituraDaCamada }) {
  return (
    <>
      <div>
        <span>Índice de {leitura.scopeName}</span>
        <strong>
          {model.summary.index === null
            ? "Sem índice"
            : formatDecimal(model.summary.index)}
        </strong>
        <small>escala de 0 a 10</small>
      </div>
      <div>
        <span>Cobertura do índice</span>
        <strong>{formatPercent(model.summary.coveragePct)}</strong>
        <small>
          {formatInteger(model.summary.scoredVotes)} de{" "}
          {formatInteger(model.summary.totalVotes)} votos em partidos com
          nota
        </small>
      </div>
    </>
  );
}

export function ResumoDoRecorte({ model, leitura }: { model: PollingModel; leitura: LeituraDaCamada }) {
  const Cartoes = leitura.isCandidate ? CartoesDaCandidata : leitura.isPartyShare ? CartoesDaSigla : CartoesDoIndice;
  return (
    <section className="analysis-summary" aria-label="Resumo do recorte">
      <Cartoes model={model} leitura={leitura} />
      <div>
        <span>Locais de votação</span>
        <strong>{formatInteger(model.summary.placeCount)}</strong>
        <small>
          {formatInteger(model.summary.neighborhoodCount)} bairros ·{" "}
          {formatInteger(model.summary.electorate)} eleitores
        </small>
      </div>
    </section>
  );
}

export function BlocosDoRecorte({
  model,
  leitura,
  registry,
}: {
  model: PollingModel;
  leitura: LeituraDaCamada;
  registry: PartySpectrumRegistry;
}) {
  if (!leitura.dataReady || leitura.isPartyShare || leitura.isCandidate || model.summary.index === null) {
    return null;
  }
  return (
    <section className="insight-section" aria-label="Blocos no recorte">
      <div className="section-heading-inline">
        <SlidersHorizontal size={14} />
        <strong>Participação dos blocos em {leitura.scopeName}</strong>
      </div>
      <div className="insight-list">
        {SPECTRUM_BLOCKS.map((block) => (
          <div key={block}>
            <span>{SPECTRUM_BLOCK_LABELS[block]}</span>
            <strong>{formatPercent(model.summary.blockSharePct[block])}</strong>
          </div>
        ))}
      </div>
      <small className="registration-metric-help">
        Quem vota nos locais deste recorte{" "}
        {describeSpectrumIndex(model.summary.index, registry)}. Percentuais
        sobre os votos com nota.
      </small>
    </section>
  );
}

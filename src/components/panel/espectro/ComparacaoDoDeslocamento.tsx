/**
 * Escolha do pleito de comparação do deslocamento do índice, com aviso quando as ondas
 * do survey ou os cargos dos dois pleitos diferem.
 */
import { GitCompareArrows, TriangleAlert } from "lucide-react";
import { getSpectrumContestLabel } from "../../../utils/spectrum/index.ts";
import type { VisaoDoEspectro } from "./visao.ts";

export function ComparacaoDoDeslocamento({ visao }: { visao: VisaoDoEspectro }) {
  const { model, onComparisonContestChange, setShowAllRanking, comparisonContest, comparisonOptions, shiftRequested, wavesDiffer, officesDiffer, contestLabel, comparisonLabel } = visao;
  return (
    <>
        <section
          className="election-comparison-box"
          aria-label="Pleito de comparação do deslocamento"
        >
          <div>
            <GitCompareArrows size={14} />
            <strong>Comparar com</strong>
          </div>
          <select
            value={comparisonContest?.id ?? ""}
            onChange={(event) => {
              onComparisonContestChange(event.target.value || null);
              setShowAllRanking(false);
            }}
          >
            <option value="">Sem comparação</option>
            {comparisonOptions.map((contest) => (
              <option value={contest.id} key={contest.id}>
                {getSpectrumContestLabel(contest)}
              </option>
            ))}
          </select>
          {shiftRequested && !comparisonContest ? (
            <small role="status">
              Escolha um pleito de comparação para ver o deslocamento. Até lá, o
              mapa mostra o índice ideológico do pleito analisado.
            </small>
          ) : comparisonContest ? (
            <small>
              Deslocamento = índice de {contestLabel} menos índice de{" "}
              {comparisonLabel}, em pontos da escala 0–10. Positivo = moveu para a
              direita.
            </small>
          ) : (
            <small>
              Com um pleito de comparação, o indicador “Deslocamento do índice”
              mostra quanto cada município se moveu na escala 0–10.
            </small>
          )}
          {wavesDiffer && (
            <small className="registration-metric-help" role="note">
              <TriangleAlert size={12} /> Ondas diferentes do survey (
              {model.comparisonWave?.year} vs {model.wave.year}): parte do
              deslocamento vem da reavaliação dos partidos pelos especialistas,
              não do eleitorado. Leia como tendência, não como medida exata.
            </small>
          )}
          {officesDiffer && (
            <small className="registration-metric-help" role="note">
              <TriangleAlert size={12} /> Cargos diferentes; leia como mudança de
              contexto, não de eleitorado.
            </small>
          )}
        </section>
    </>
  );
}

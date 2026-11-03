/**
 * Visão "Geral" de um grupo: o crescimento da votação ao longo das eleições.
 * Gráfico de linhas (formato da curva) e régua de setas (número de cada passagem).
 *
 * Invariante: pleito sem apuração INTERROMPE o segmento, nunca é interpolado.
 * Cada passagem leva glifo (▲ subiu, ▼ caiu, ▬ igual), que dobra a informação do sinal.
 */
import { Download, TrendingUp } from "lucide-react";
import { useState } from "react";
import type { GrowthArrow, GrowthModel, GrowthSeries } from "../../types/candidate/index.ts";
import { formatInteger } from "../../utils/electorate";
import { classe } from "./comum.ts";
import { CORES_SERIE, geometriaDoCrescimento, type ModoEixo } from "./crescimentoComum.ts";
import { GraficoDeCrescimento } from "./GraficoDeCrescimento.tsx";
import { SeletorDeRecortes } from "./SeletorDeRecortes.tsx";

export { MAX_RECORTES } from "./crescimentoComum.ts";

function formatVariacao(pct: number): string {
  const sinal = pct > 0 ? "+" : pct < 0 ? "−" : "";
  const abs = Math.abs(pct).toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
  return `${sinal}${abs}%`;
}

function glifo(pct: number): string {
  if (pct > 0) return "▲";
  if (pct < 0) return "▼";
  return "▬";
}

function Seta({ seta }: { seta: GrowthArrow }) {
  if (seta.variacaoPct === null) {
    return (
      <span className={classe("growth-arrow growth-arrow--vazia")}>
        <span aria-hidden>→</span>
        <small>sem apuração dos dois lados</small>
      </span>
    );
  }
  return (
    <span
      className={classe(
        seta.comparavel
          ? "growth-arrow"
          : "growth-arrow growth-arrow--incomparavel"
      )}
      title={
        seta.comparavel
          ? undefined
          : "Cargos ou turnos diferentes: a variação está calculada, mas não são a mesma disputa."
      }
    >
      <span aria-hidden>→</span>
      <strong>
        {glifo(seta.variacaoPct)} {formatVariacao(seta.variacaoPct)}
      </strong>
      {!seta.comparavel && <small>cargos diferentes</small>}
    </span>
  );
}

function ReguaDeSetas({ serie, cor }: { serie: GrowthSeries; cor: string }) {
  const setaPorDestino = new Map(
    serie.arrows.map((seta) => [seta.paraContestId, seta]),
  );
  return (
    <div className={classe("growth-track")}>
      <div className={classe("growth-track__label")}>
        <span className={classe("growth-swatch")} style={{ background: cor }} aria-hidden />
        <strong>{serie.label}</strong>
        {serie.variacaoTotalPct !== null && (
          <small>
            {serie.points[0].electionYear} a{" "}
            {serie.points[serie.points.length - 1].electionYear}:{" "}
            {glifo(serie.variacaoTotalPct)}{" "}
            {formatVariacao(serie.variacaoTotalPct)}
            {serie.variacaoTotalComparavel ? "" : " (cargos diferentes)"}
          </small>
        )}
      </div>
      <div className={classe("growth-track__steps")}>
        {serie.points.map((ponto, indice) => {
          const seta = setaPorDestino.get(ponto.contestId);
          return (
            <span className={classe("growth-step")} key={ponto.contestId}>
              {indice > 0 && seta && <Seta seta={seta} />}
              <span className={classe("growth-node")}>
                <b>{ponto.electionYear}</b>
                <span>
                  {ponto.votos === null
                    ? "sem apuração"
                    : `${formatInteger(ponto.votos)} votos`}
                </span>
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function AlternanciaDoEixo({ modo, onModo }: { modo: ModoEixo; onModo: (modo: ModoEixo) => void }) {
  return (
    <div className={classe("stats-toggle")} role="group" aria-label="Escala do gráfico">
      <button
        type="button"
        className={classe(modo === "votos" ? "stats-toggle--active" : "")}
        aria-pressed={modo === "votos"}
        onClick={() => onModo("votos")}
      >
        Votos
      </button>
      <button
        type="button"
        className={classe(modo === "indice" ? "stats-toggle--active" : "")}
        aria-pressed={modo === "indice"}
        onClick={() => onModo("indice")}
      >
        Crescimento (base 100)
      </button>
    </div>
  );
}

function PainelDoGrafico({ model, onExport }: { model: GrowthModel; onExport: () => void }) {
  const [modo, setModo] = useState<ModoEixo>("votos");
  const geometria = geometriaDoCrescimento(model, modo);
  return (
    <div className={classe("stats-panel")}>
      <div className={classe("stats-panel__heading")}>
        <span>
          <TrendingUp size={14} aria-hidden /> Votos por eleição
        </span>
        <div className={classe("growth-heading-actions")}>
          <AlternanciaDoEixo modo={modo} onModo={setModo} />
          <button type="button" className={classe("stats-export")} onClick={onExport}>
            <Download size={14} aria-hidden /> CSV
          </button>
        </div>
      </div>

      {model.series.some((serie) =>
        serie.points.some((ponto) => ponto.votos === null),
      ) && (
        <p className={classe("stats-note")}>
          O trecho <strong>tracejado</strong> liga dois pontos com uma
          eleição sem apuração no meio. Ele mostra que é a mesma série —
          não é votação estimada, e por isso a seta correspondente fica
          sem número em vez de marcar queda.
        </p>
      )}

      {geometria.achatado && (
        <p className={classe("stats-note")}>
          As linhas menores ficam coladas na base porque a maior é muitas
          vezes maior que elas — é a escala, não a votação. Para comparar
          o crescimento lado a lado, troque para{" "}
          <strong>Crescimento (base 100)</strong>: cada linha parte de 100
          na sua primeira eleição e mostra o quanto andou desde ali.
        </p>
      )}

      <GraficoDeCrescimento model={model} geometria={geometria} modo={modo} />
    </div>
  );
}

export function GrowthView({
  model,
  selecionados,
  onToggle,
  onLimpar,
  onExport,
}: {
  model: GrowthModel;
  selecionados: string[];
  onToggle: (id: string) => void;
  onLimpar: () => void;
  onExport: () => void;
}) {
  return (
    <section aria-label="Crescimento ao longo das eleições">
      <p className={classe("stats-lede")}>
        <strong>
          {model.grupo === "municipais"
            ? "Geral · eleições municipais"
            : "Geral · eleições federais e estaduais"}
        </strong>
      </p>

      <p className={classe("stats-note stats-note--intro")}>
        Cada eleição é um ponto: o ano, quantos votos ela fez e, na seta, quanto
        isso mudou em relação à eleição anterior. Marque itens em{" "}
        <strong>{model.breakdownLabel}</strong>, ao lado, para ver quem cresceu
        mais e quem ficou para trás.
      </p>

      {model.temCargosDiferentes && (
        <p className={classe("stats-note stats-note--warning")}>
          Este grupo tem cargos diferentes. A variação entre eles continua
          calculada, porque é o crescimento que interessa acompanhar, mas sai
          marcada como <em>cargos diferentes</em>: disputar uma cadeira na
          Câmara e disputar a Assembleia não são a mesma corrida, e a taxa entre
          as duas não mede a mesma coisa que a taxa entre duas eleições do mesmo
          cargo.
        </p>
      )}

      <div className={classe("growth-layout")}>
        <div className={classe("growth-main")}>
          <PainelDoGrafico model={model} onExport={onExport} />

          <div className={classe("stats-panel")}>
            <div className={classe("stats-panel__heading")}>
              <span>
                <TrendingUp size={14} aria-hidden /> Crescimento entre eleições
              </span>
            </div>
            {model.series.map((serie, indice) => (
              <ReguaDeSetas
                key={serie.id}
                serie={serie}
                cor={CORES_SERIE[indice % CORES_SERIE.length]}
              />
            ))}
          </div>
        </div>

        <SeletorDeRecortes
          model={model}
          selecionados={selecionados}
          onToggle={onToggle}
          onLimpar={onLimpar}
        />
      </div>
    </section>
  );
}

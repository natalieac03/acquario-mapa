/**
 * Resumo executivo: no máximo quatro frases (teto duro), só de número apurado e sem
 * nenhuma leitura política. Os cortes são escritos com o número REAL de municípios do
 * recorte: "os 20 primeiros" num pleito de 8 municípios seria frase falsa.
 */
import { getOfficeLabel } from "../candidate.ts";
import { formatInteger, formatPercent } from "../electorate.ts";
import { getAvailableIndicators, type ReportDataset } from "../reportDataset.ts";
import { ESTADO } from "../../config/estado.ts";
import { mediana } from "../stats.ts";
import type { ConcentrationAnalysis } from "./concentracao.ts";
import { contarMunicipios } from "./indicador.ts";

export type ExecutiveSummary = {
  frases: string[];
};

const MAX_FRASES_RESUMO = 4;

function fraseDoPleito(dataset: ReportDataset) {
  const cargo = getOfficeLabel({
    officeCode: dataset.officeCode,
    officeName: dataset.officeName,
    round: dataset.round,
  });
  return (
    `Eleição de ${dataset.electionYear} para ${cargo}: ` +
    `${formatInteger(dataset.votosNoPleito)} votos nominais apurados em ` +
    `${contarMunicipios(dataset.municipios.length)} ${ESTADO.de}.`
  );
}

function fraseDaConcentracao(dataset: ReportDataset, concentracao: ConcentrationAnalysis) {
  const totalMunicipios = dataset.municipios.length;
  if (totalMunicipios <= 1 || concentracao.top5Pct === null || concentracao.top20Pct === null) return null;
  const primeiroCorte = Math.min(5, totalMunicipios);
  const segundoCorte = Math.min(20, totalMunicipios);
  return primeiroCorte === segundoCorte
    ? `Os ${contarMunicipios(primeiroCorte)} mais votados reúnem ` +
        `${formatPercent(concentracao.top5Pct)} dos votos.`
    : `Os ${contarMunicipios(primeiroCorte)} mais votados reúnem ` +
        `${formatPercent(concentracao.top5Pct)} dos votos e os ` +
        `${segundoCorte} primeiros, ${formatPercent(concentracao.top20Pct)}.`;
}

function fraseDoDesempenho(dataset: ReportDataset) {
  const percentuais = dataset.analiticos.map(
    (municipio) => municipio.percentualValidos as number,
  );
  const medianaPct = mediana(percentuais);
  if (medianaPct === null) {
    return (
      `Nenhum dos ${contarMunicipios(dataset.municipios.length)} do ` +
      "recorte tem total de votos válidos apurado."
    );
  }
  return (
    `${formatInteger(dataset.analiticos.length)} de ` +
    `${contarMunicipios(dataset.municipios.length)} ${dataset.analiticos.length === 1 ? "tem" : "têm"} percentual ` +
    `dos válidos apurado; a mediana é ${formatPercent(medianaPct)} e o maior ` +
    `valor, ${formatPercent(Math.max(...percentuais))}.`
  );
}

function fraseDosIndicadores(dataset: ReportDataset) {
  const disponiveis = getAvailableIndicators(dataset).length;
  const total = dataset.indicadores.length;
  const restantes = total - disponiveis;
  return (
    `${formatInteger(disponiveis)} dos ${formatInteger(total)} indicadores ` +
    `territoriais ${disponiveis === 1 ? "tem" : "têm"} dado suficiente para ` +
    `cruzamento neste recorte; ${
      restantes === 1
        ? "o restante está declarado"
        : `os ${formatInteger(restantes)} restantes estão declarados`
    } como não analisado${restantes === 1 ? "" : "s"}.`
  );
}

export function buildExecutiveSummary(input: {
  dataset: ReportDataset;
  concentracao: ConcentrationAnalysis;
}): ExecutiveSummary {
  const { dataset, concentracao } = input;
  const frases = [
    fraseDoPleito(dataset),
    fraseDaConcentracao(dataset, concentracao),
    fraseDoDesempenho(dataset),
    fraseDosIndicadores(dataset),
  ].filter((frase): frase is string => frase !== null);
  return { frases: frases.slice(0, MAX_FRASES_RESUMO) };
}


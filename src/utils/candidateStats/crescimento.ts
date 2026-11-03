/**
 * Visão "Geral" de crescimento de um grupo de pleitos (municipais ou federais/estaduais)
 * e o CSV dela. null com menos de dois pleitos: sem par não há crescimento.
 * - Pleitos em ordem cronológica; variação % de um para o outro com 1 casa, null sem
 *   base positiva.
 * - Dois pleitos só são COMPARÁVEIS com mesmo cargo e turno; entre cargos diferentes a
 *   variação continua exibida, mas marcada como não comparável.
 * - Recortes do seletor ordenados pelo voto no pleito MAIS RECENTE em que aparecem
 *   (que também define o rótulo), nunca pela soma entre eleições. Os bairros saem da
 *   única cidade dos pleitos municipais, quando todos correm na mesma.
 * - Recorte sem apuração no pleito é null; no CSV, célula vazia, nunca 0 (seria "deu
 *   zero voto", e a planilha somaria). "Comparável" só é preenchido quando há variação.
 */
import type { CandidateContest, CandidateDataset, GrowthArrow, GrowthGroupId, GrowthModel, GrowthOption, GrowthPoint, GrowthSeries, MunicipalScope } from "../../types/candidate/index.ts";
import { getOfficeShort } from "../candidate.ts";
import { createCsv, formatCsvDecimal, type CsvCell } from "../csv.ts";
import { getMunicipalScope, groupContests } from "./carreira.ts";

function variacao(de: number | null, para: number | null): number | null {
  if (de === null || para === null || de <= 0) return null;
  return Math.round(((para - de) / de) * 1000) / 10;
}

function pontoDoPleito(contest: CandidateContest, votos: number | null): GrowthPoint {
  return {
    contestId: contest.id,
    electionYear: contest.electionYear,
    officeCode: contest.officeCode,
    officeName: contest.officeName,
    officeShort: getOfficeShort(contest.officeCode, contest.officeName),
    round: contest.round,
    votos,
  };
}

function pleitosDoGrupo(
  dataset: CandidateDataset,
  grupo: GrowthGroupId,
): CandidateContest[] {
  return [...groupContests(dataset)[grupo]].sort(
    (a, b) =>
      a.electionYear - b.electionYear ||
      a.round - b.round ||
      a.officeCode - b.officeCode,
  );
}

function construirSetas(points: GrowthPoint[]): GrowthArrow[] {
  const arrows: GrowthArrow[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const de = points[i - 1];
    const para = points[i];
    arrows.push({
      deContestId: de.contestId,
      paraContestId: para.contestId,
      anoDe: de.electionYear,
      anoPara: para.electionYear,
      votosDe: de.votos,
      votosPara: para.votos,
      variacaoPct: variacao(de.votos, para.votos),
      comparavel: de.officeCode === para.officeCode && de.round === para.round,
    });
  }
  return arrows;
}

function construirSerie(
  id: string,
  label: string,
  points: GrowthPoint[],
): GrowthSeries {
  const comVoto = points.filter((ponto) => ponto.votos !== null);
  const primeiro = comVoto[0] ?? null;
  const ultimo = comVoto.length > 1 ? comVoto[comVoto.length - 1] : null;
  return {
    id,
    label,
    points,
    arrows: construirSetas(points),
    variacaoTotalPct: ultimo ? variacao(primeiro?.votos ?? null, ultimo.votos) : null,
    variacaoTotalComparavel:
      !!primeiro &&
      !!ultimo &&
      primeiro.officeCode === ultimo.officeCode &&
      primeiro.round === ultimo.round,
  };
}

function construirOpcoes(
  pleitos: CandidateContest[],
  grupo: GrowthGroupId,
  focoIbge: string | null,
): GrowthOption[] {
  const porId = new Map<string, GrowthOption>();
  for (const contest of [...pleitos].reverse()) {
    if (grupo === "municipais") {
      const mapa = focoIbge ? contest.bairros?.[focoIbge] : null;
      if (!mapa) continue;
      for (const [chave, votos] of Object.entries(mapa)) {
        const id = `bairro:${chave}`;
        if (!porId.has(id)) {
          porId.set(id, { id, label: chave, votosRecentes: votos });
        }
      }
    } else {
      for (const [ibge, municipio] of Object.entries(contest.municipios)) {
        const id = `ibge:${ibge}`;
        if (!porId.has(id)) {
          porId.set(id, {
            id,
            label: municipio.nome,
            votosRecentes: municipio.votos,
          });
        }
      }
    }
  }
  return [...porId.values()].sort(
    (a, b) =>
      b.votosRecentes - a.votosRecentes ||
      a.label.localeCompare(b.label, "pt-BR"),
  );
}

function votosDoRecorte(
  contest: CandidateContest,
  recorteId: string,
  focoIbge: string | null,
): number | null {
  if (recorteId.startsWith("bairro:")) {
    const chave = recorteId.slice("bairro:".length);
    const mapa = focoIbge ? contest.bairros?.[focoIbge] : null;
    if (!mapa) return null;
    return mapa[chave] ?? null;
  }
  if (recorteId.startsWith("ibge:")) {
    const ibge = recorteId.slice("ibge:".length);
    return contest.municipios[ibge]?.votos ?? null;
  }
  return null;
}

function cidadeDoGrupoMunicipal(pleitos: CandidateContest[]): MunicipalScope | null {
  let foco: MunicipalScope | null = null;
  for (const contest of pleitos) {
    const escopo = getMunicipalScope(contest);
    if (!escopo) return null;
    if (foco && foco.ibgeCode !== escopo.ibgeCode) return null;
    foco = foco ?? escopo;
  }
  return foco;
}

export function buildGrowthModel(
  dataset: CandidateDataset,
  grupo: GrowthGroupId,
  selecionados: readonly string[] = [],
): GrowthModel | null {
  const pleitos = pleitosDoGrupo(dataset, grupo);
  if (pleitos.length < 2) return null;

  const cidade = grupo === "municipais" ? cidadeDoGrupoMunicipal(pleitos) : null;
  const focoIbge = cidade?.ibgeCode ?? null;

  const totalPoints = pleitos.map((contest) =>
    pontoDoPleito(contest, contest.votosNoEstado),
  );
  const totalLabel = cidade ? `Total em ${cidade.nome}` : "Total da candidatura";

  const options = construirOpcoes(pleitos, grupo, focoIbge);
  const rotulos = new Map(options.map((opcao) => [opcao.id, opcao.label]));

  const series: GrowthSeries[] = [construirSerie("total", totalLabel, totalPoints)];
  for (const id of selecionados) {
    if (!rotulos.has(id)) continue;
    series.push(
      construirSerie(
        id,
        rotulos.get(id) as string,
        pleitos.map((contest) =>
          pontoDoPleito(contest, votosDoRecorte(contest, id, focoIbge)),
        ),
      ),
    );
  }

  const cargos = new Set(pleitos.map((contest) => `${contest.officeCode}-${contest.round}`));

  return {
    grupo,
    pleitos: totalPoints,
    series,
    breakdownLabel: cidade ? `Bairros de ${cidade.nome}` : "Municípios",
    options,
    temCargosDiferentes: cargos.size > 1,
  };
}

export function createGrowthCsv(model: GrowthModel): string {
  const headers = [
    "Recorte",
    "Ano",
    "Cargo",
    "Turno",
    "Votos",
    "Variação % desde o pleito anterior",
    "Comparável",
  ];
  const rows: CsvCell[][] = [];
  for (const serie of model.series) {
    const setaPorDestino = new Map(
      serie.arrows.map((seta) => [seta.paraContestId, seta]),
    );
    for (const ponto of serie.points) {
      const seta = setaPorDestino.get(ponto.contestId);
      rows.push([
        serie.label,
        ponto.electionYear,
        ponto.officeName,
        ponto.round,
        ponto.votos ?? "",
        seta?.variacaoPct != null ? formatCsvDecimal(seta.variacaoPct) : "",
        seta?.variacaoPct != null
          ? seta.comparavel
            ? "sim"
            : "cargos diferentes"
          : "",
      ]);
    }
  }
  return createCsv(headers, rows);
}

export function getGrowthCsvFilename(
  dataset: CandidateDataset,
  grupo: GrowthGroupId,
): string {
  const sufixo = grupo === "municipais" ? "municipais" : "federais-estaduais";
  return `estatisticas-crescimento-${dataset.metadata.slug}-${sufixo}.csv`;
}


/**
 * Agregados de carreira da candidata: grupos de pleitos, melhor votação, crescimento,
 * cartões da visão geral, destaques por município e CSV da trajetória.
 * - Grupos DERIVADOS do dado (municipal = Prefeita 11 e Vereadora 13), nunca anos fixos;
 *   mais recente primeiro, 1º turno antes do 2º no mesmo ano.
 * - Crescimento só entre os dois municipais mais recentes COMPARÁVEIS (mesmo cargo e
 *   turno, anos diferentes); sem par, null. Arredondamentos declarados: 1 casa aqui,
 *   2 casas no % dos válidos.
 * - "Municípios alcançados" é UNIÃO, nunca soma; "Campanhas" conta ano+cargo (2º turno é
 *   a mesma campanha). O CSV não tem linha de total, de propósito.
 * - % dos válidos no estado só em disputa estadual (em municipal cada cidade é outra
 *   eleição: null); o denominador soma os municípios onde ela teve voto, e a tela diz.
 * - Pleito municipal com uma cidade lê na régua dela; senão, leitura estadual. Destaques:
 *   o mais recente de CADA universo, sem somar; sem voto apurado, lista vazia, nunca zero.
 */
import type { CandidateContest, CandidateDataset, CandidateMunicipioDestaque, CareerBest, CareerOverview, ContestGroups, GrowthComparison, MunicipalScope } from "../../types/candidate/index.ts";
import { getOfficeShort } from "../candidate.ts";
import { createCsv, type CsvCell } from "../csv.ts";

const MUNICIPAL_OFFICE_CODES = new Set([11, 13]);

export function isMunicipalContest(contest: Pick<CandidateContest, "officeCode">): boolean {
  return MUNICIPAL_OFFICE_CODES.has(contest.officeCode);
}

export function groupContests(dataset: CandidateDataset): ContestGroups {
  const ordered = [...dataset.contests].sort(
    (a, b) =>
      b.electionYear - a.electionYear ||
      a.round - b.round ||
      a.officeCode - b.officeCode,
  );
  return {
    municipais: ordered.filter((contest) => isMunicipalContest(contest)),
    federaisEstaduais: ordered.filter((contest) => !isMunicipalContest(contest)),
  };
}

export function buildCareerBest(dataset: CandidateDataset): CareerBest | null {
  let best: CandidateContest | null = null;
  for (const contest of dataset.contests) {
    if (best === null || contest.votosNoEstado > best.votosNoEstado) {
      best = contest;
    }
  }
  if (!best) return null;
  return {
    contestId: best.id,
    electionYear: best.electionYear,
    officeName: best.officeName,
    round: best.round,
    votos: best.votosNoEstado,
  };
}

export function buildMunicipalGrowth(
  dataset: CandidateDataset,
): GrowthComparison | null {
  const municipais = groupContests(dataset).municipais;
  for (const recente of municipais) {
    const anterior = municipais.find(
      (contest) =>
        contest.officeCode === recente.officeCode &&
        contest.round === recente.round &&
        contest.electionYear < recente.electionYear,
    );
    if (!anterior || anterior.votosNoEstado <= 0) continue;
    return {
      anteriorId: anterior.id,
      recenteId: recente.id,
      officeCode: recente.officeCode,
      officeName: recente.officeName,
      round: recente.round,
      anoAnterior: anterior.electionYear,
      anoRecente: recente.electionYear,
      votosAnterior: anterior.votosNoEstado,
      votosRecente: recente.votosNoEstado,
      variacaoPct:
        Math.round(
          ((recente.votosNoEstado - anterior.votosNoEstado) /
            anterior.votosNoEstado) *
            1000,
        ) / 10,
    };
  }
  return null;
}

export function buildCareerOverview(dataset: CandidateDataset): CareerOverview {
  const alcancados = new Set<string>();
  const campanhas = new Set<string>();
  for (const contest of dataset.contests) {
    campanhas.add(`${contest.electionYear}-${contest.officeCode}`);
    for (const ibge of Object.keys(contest.municipios)) alcancados.add(ibge);
  }
  return {
    best: buildCareerBest(dataset),
    growth: buildMunicipalGrowth(dataset),
    municipiosAlcancados: alcancados.size,
    campanhas: campanhas.size,
  };
}

export function pctValidosNoEstado(contest: CandidateContest): number | null {
  if (isMunicipalContest(contest)) return null;
  let validos = 0;
  for (const municipio of Object.values(contest.municipios)) {
    validos += municipio.validos;
  }
  if (validos <= 0) return null;
  return Math.round((contest.votosNoEstado / validos) * 100 * 100) / 100;
}

export function getMunicipalScope(
  contest: CandidateContest,
): MunicipalScope | null {
  if (!isMunicipalContest(contest)) return null;
  const entradas = Object.entries(contest.municipios);
  if (entradas.length !== 1) return null;
  const [ibgeCode, municipio] = entradas[0];
  return {
    ibgeCode,
    nome: municipio.nome,
    votos: municipio.votos,
    validos: municipio.validos,
    percentualValidos: municipio.percentualValidos,
    posicaoNoMunicipio: municipio.posicaoNoMunicipio,
    candidaturasComVoto: municipio.candidaturasComVoto,
  };
}

export function getMunicipioDestaques(
  dataset: CandidateDataset,
  ibgeCode: string,
): CandidateMunicipioDestaque[] {
  const maisRecentePorUniverso = new Map<string, CandidateMunicipioDestaque>();

  const ordenados = [...dataset.contests].sort(
    (a, b) => b.electionYear - a.electionYear || b.round - a.round,
  );

  for (const contest of ordenados) {
    const municipio = contest.municipios[ibgeCode];
    if (!municipio || municipio.votos <= 0) continue;
    const municipal = isMunicipalContest(contest);
    const universo = municipal ? "municipal" : "estadual";
    if (maisRecentePorUniverso.has(universo)) continue;
    maisRecentePorUniverso.set(universo, {
      contestId: contest.id,
      electionYear: contest.electionYear,
      officeCode: contest.officeCode,
      officeName: contest.officeName,
      officeShort: getOfficeShort(contest.officeCode, contest.officeName),
      round: contest.round,
      municipal,
      votos: municipio.votos,
      percentualValidos: municipio.percentualValidos,
      posicaoNoMunicipio: municipio.posicaoNoMunicipio,
      candidaturasComVoto: municipio.candidaturasComVoto,
    });
  }

  return [...maisRecentePorUniverso.values()].sort(
    (a, b) => b.electionYear - a.electionYear || b.round - a.round,
  );
}


export function createTrajectoryCsv(dataset: CandidateDataset): string {
  const ordered = [...dataset.contests].sort(
    (a, b) => a.electionYear - b.electionYear || a.round - b.round,
  );
  const headers = [
    "Ano",
    "Cargo",
    "Turno",
    "Partido",
    "Resultado",
    "Votos no estado",
    "Municípios com voto",
  ];
  const rows: CsvCell[][] = ordered.map((contest) => [
    contest.electionYear,
    contest.officeName,
    contest.round,
    contest.candidatura.partido,
    contest.candidatura.resultado,
    contest.votosNoEstado,
    contest.municipiosComVoto,
  ]);
  return createCsv(headers, rows);
}

export function getTrajectoryCsvFilename(dataset: CandidateDataset): string {
  return `estatisticas-trajetoria-${dataset.metadata.slug}.csv`;
}


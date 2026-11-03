/**
 * Recorte "ranking" de `votacao_da_candidata`: ranking municipal de um pleito dela,
 * ou a linha de um município citado com a posição nele.
 *
 * - Mesmo ranking da aba da candidata: município sem valor da métrica (denominador
 *   ausente) fica FORA, nunca com 0.
 * - "menores" só inverte a leitura da lista; a posição devolvida continua sendo a
 *   do ranking decrescente.
 */
import type { ContextoAgente, RespostaFerramenta } from "../../../types/agent";
import type { CandidateContest, CandidateRankingMetricId } from "../../../types/candidate/index.ts";
import type { MunicipalityProfile } from "../../../types/electorate";
import {
  buildMunicipioRanking,
  getCandidateRankingMetric,
  getContestLabel,
} from "../../candidate.ts";
import { isMunicipalContest } from "../../candidateStats/index.ts";
import { plural, truncar } from "../avisos.ts";
import { arredondar } from "../comum.ts";
import { resolverPleitoDaCandidata } from "../resolvers.ts";
import {
  fonteDaCandidata,
  motivoPleitoNaoEncontrado,
  semVotacao,
  type ConsultaDaCandidata,
} from "./candidata.ts";

type LinhaDoRanking = ReturnType<typeof buildMunicipioRanking>[number];

type Ranking = {
  contest: CandidateContest;
  metricaId: CandidateRankingMetricId;
  rotuloMetrica: string;
  completo: LinhaDoRanking[];
  resumoBase: Record<string, unknown>;
};

function resumoBase(consulta: ConsultaDaCandidata, contest: CandidateContest, metricaId: string, rotulo: string) {
  return {
    candidata: consulta.candidata,
    recorte: consulta.recorte,
    pleito: getContestLabel(contest),
    ano: contest.electionYear,
    cargo: contest.officeName,
    turno: contest.round,
    metrica: metricaId,
    rotuloMetrica: rotulo,
    votosNoPleito: contest.votosNoEstado,
    municipiosComVoto: contest.municipiosComVoto,
    ordem: consulta.ordem,
  };
}

function montarRanking(
  consulta: ConsultaDaCandidata,
  contexto: ContextoAgente,
  metricaPedida: unknown,
): Ranking | RespostaFerramenta {
  const contest = resolverPleitoDaCandidata(consulta.dataset.contests, consulta.pleitoPedido);
  if (!contest) {
    return { ok: false, motivo: motivoPleitoNaoEncontrado(consulta, String(consulta.pleitoPedido)) };
  }
  const metricaId = (typeof metricaPedida === "string" ? metricaPedida : "votos") as CandidateRankingMetricId;
  const metrica = getCandidateRankingMetric(metricaId);
  if (metrica.requiresElectorate && !contexto.indiceEleitorado) {
    return {
      ok: false,
      motivo: `A métrica "${metrica.label}" precisa do eleitorado apto por município, e o snapshot do eleitorado ainda é placeholder nesta instalação. Rode \`bash gerar_dados.sh\` ou peça a métrica "votos".`,
    };
  }
  const completo = buildMunicipioRanking(contest, metricaId, contexto.indiceEleitorado, Number.MAX_SAFE_INTEGER);
  return {
    contest,
    metricaId,
    rotuloMetrica: metrica.label,
    completo,
    resumoBase: resumoBase(consulta, contest, metricaId, metrica.label),
  };
}

function avisosDoRanking(consulta: ConsultaDaCandidata, ranking: Ranking) {
  const { contest, completo } = ranking;
  if (isMunicipalContest(contest)) {
    consulta.avisos.push(
      `${getContestLabel(contest)} é uma eleição municipal: a disputa acontece dentro de uma cidade, e o número não se compara com o de outras cidades.`,
    );
  }
  const municipiosNoPleito = Object.keys(contest.municipios).length;
  if (completo.length < municipiosNoPleito) {
    const fora = municipiosNoPleito - completo.length;
    consulta.avisos.push(
      `${fora} ${plural(fora, "município ficou", "municípios ficaram")} fora do ranking por não ter valor de "${ranking.rotuloMetrica}" (valor null, nunca zero).`,
    );
  }
}

function percentuais(contest: CandidateContest, ibgeCode: string) {
  return {
    percentualValidos: arredondar(contest.municipios[ibgeCode].percentualValidos),
    percentualDoPartido: arredondar(contest.municipios[ibgeCode].percentualDoPartido),
  };
}

function rankingDeUmMunicipio(
  consulta: ConsultaDaCandidata,
  ranking: Ranking,
  municipio: MunicipalityProfile,
): RespostaFerramenta {
  const { contest, completo } = ranking;
  const fonte = fonteDaCandidata(consulta.dataset, contest);
  const doMunicipio = { ...ranking.resumoBase, municipio: municipio.name, codigoIbge: municipio.ibgeCode };
  const bruto = contest.municipios[municipio.ibgeCode];
  if (!bruto) {
    return semVotacao(
      fonte,
      consulta.avisos,
      `${consulta.candidata} não tem votação apurada em ${municipio.name} em ${getContestLabel(contest)}. "Sem voto apurado" não é "zero voto".`,
      doMunicipio,
    );
  }
  const linha = completo.find((item) => item.ibgeCode === municipio.ibgeCode);
  if (!linha) {
    return semVotacao(
      fonte,
      consulta.avisos,
      `${municipio.name} tem ${bruto.votos} votos apurados de ${consulta.candidata} em ${getContestLabel(contest)}, mas a métrica "${ranking.rotuloMetrica}" é null ali (falta o denominador) e por isso a linha fica fora do ranking.`,
      { ...doMunicipio, votos: bruto.votos },
    );
  }
  return {
    ok: true,
    tipo: "votacao_da_candidata",
    total: 1,
    dados: [
      {
        posicaoNoRanking: completo.indexOf(linha) + 1,
        codigoIbge: linha.ibgeCode,
        municipio: linha.nome,
        votos: linha.votos,
        valor: arredondar(linha.value),
        ...percentuais(contest, linha.ibgeCode),
        posicaoNoMunicipio: linha.posicaoNoMunicipio,
        candidaturasComVoto: contest.municipios[linha.ibgeCode].candidaturasComVoto,
        eleitorado: linha.eleitorado,
      },
    ],
    fonte,
    avisos: consulta.avisos,
    resumo: {
      ...ranking.resumoBase,
      municipio: linha.nome,
      codigoIbge: linha.ibgeCode,
      municipiosNoRanking: completo.length,
      temVotoApurado: true,
    },
  };
}

export function votacaoNoRanking(
  consulta: ConsultaDaCandidata,
  contexto: ContextoAgente,
  metricaPedida: unknown,
): RespostaFerramenta {
  const ranking = montarRanking(consulta, contexto, metricaPedida);
  if ("ok" in ranking) return ranking;
  avisosDoRanking(consulta, ranking);
  if (consulta.municipio) return rankingDeUmMunicipio(consulta, ranking, consulta.municipio);

  const { contest, completo } = ranking;
  const ordenadas = consulta.ordem === "menores" ? [...completo].reverse() : completo;
  const recortadas = truncar(ordenadas, consulta.limite, consulta.avisos, "municípios");
  return {
    ok: true,
    tipo: "votacao_da_candidata",
    total: ordenadas.length,
    dados: recortadas.map((linha) => ({
      posicaoNoRanking: completo.indexOf(linha) + 1,
      codigoIbge: linha.ibgeCode,
      municipio: linha.nome,
      votos: linha.votos,
      valor: arredondar(linha.value),
      ...percentuais(contest, linha.ibgeCode),
      posicaoNoMunicipio: linha.posicaoNoMunicipio,
      eleitorado: linha.eleitorado,
    })),
    fonte: fonteDaCandidata(consulta.dataset, contest),
    avisos: consulta.avisos,
    resumo: {
      ...ranking.resumoBase,
      municipiosNoRanking: completo.length,
      concentracaoTop5Pct: contest.concentracaoPercentual.top5,
      concentracaoTop10Pct: contest.concentracaoPercentual.top10,
      temVotoApurado: ordenadas.length > 0,
    },
  };
}

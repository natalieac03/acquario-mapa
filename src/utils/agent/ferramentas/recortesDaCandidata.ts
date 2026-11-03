/**
 * Recortes de `votacao_da_candidata`: trajetória, bairros de um município e
 * destaques de um município citado sem pleito.
 *
 * - Trajetória: uma linha por eleição, em ordem cronológica, pelo mesmo motor do
 *   gráfico da aba dela. Nada é somado: voto de eleições diferentes não se soma. O
 *   resultado cru do TSE sai traduzido (quem consulta precisa saber se ela foi
 *   eleita); rótulo de vitrine é regra de tela, não do dado.
 * - Bairros: o pleito pedido ou, sem pedido, o mais recente COM bairros (não o mais
 *   recente da trajetória, que pode não ter recorte submunicipal). A posição é a do
 *   ranking decrescente; "menores" só inverte a leitura e o 1º segue o mais votado.
 * - Município sem pleito: mesmo motor do cartão "candidata neste município", a
 *   eleição mais recente de CADA universo. Prefeitura e cadeira são disputas
 *   diferentes: saem lado a lado, nunca somadas.
 */
import type { RespostaFerramenta } from "../../../types/agent";
import type { CandidateContest } from "../../../types/candidate/index.ts";
import type { MunicipalityProfile } from "../../../types/electorate";
import {
  buildTrajectory,
  formatResultado,
  getBairros,
  getContestLabel,
  listContestsComBairros,
} from "../../candidate.ts";
import { getMunicipioDestaques, isMunicipalContest } from "../../candidateStats/index.ts";
import { plural, truncar } from "../avisos.ts";
import { resolverPleitoDaCandidata, textoPreenchido } from "../resolvers.ts";
import {
  fonteDaCandidata,
  motivoPleitoNaoEncontrado,
  semVotacao,
  type ConsultaDaCandidata,
} from "./candidata.ts";

export function votacaoNaTrajetoria(consulta: ConsultaDaCandidata): RespostaFerramenta {
  const { dataset, avisos, porId } = consulta;
  const pontos = buildTrajectory(dataset);
  avisos.push(
    "Votos de eleições diferentes não se somam nem se comparam direto: cada pleito tem cargo, regras e eleitorado próprios. O que se lê entre pleitos é variação.",
  );
  const linhas = truncar(pontos, consulta.limite, avisos, "pleitos");
  return {
    ok: true,
    tipo: "votacao_da_candidata",
    total: pontos.length,
    dados: linhas.map((ponto) => {
      const contest = porId.get(ponto.id);
      return {
        pleitoId: ponto.id,
        pleito: contest ? getContestLabel(contest) : ponto.id,
        ano: ponto.electionYear,
        cargo: ponto.officeName,
        turno: ponto.round,
        partido: ponto.partido,
        votos: ponto.votos,
        resultado: formatResultado(ponto.resultado),
        municipiosComVoto: contest?.municipiosComVoto ?? null,
        posicaoNoPleito: contest?.posicaoNoEstado ?? null,
        candidaturasNoPleito: contest?.candidaturasNoPleito ?? null,
        universo: contest && isMunicipalContest(contest) ? "municipal" : "estadual/federal",
        temRecorteDeBairros: contest?.temRecorteSubmunicipal ?? false,
      };
    }),
    fonte: fonteDaCandidata(
      dataset,
      null,
      pontos.length > 0 ? pontos[pontos.length - 1].electionYear : undefined,
    ),
    avisos,
    resumo: {
      candidata: consulta.candidata,
      recorte: consulta.recorte,
      pleitos: pontos.length,
      leitura: "ordem cronológica, do pleito mais antigo para o mais recente",
    },
  };
}

function resumoDoMunicipio(consulta: ConsultaDaCandidata, municipio: MunicipalityProfile) {
  return {
    candidata: consulta.candidata,
    recorte: consulta.recorte,
    municipio: municipio.name,
    codigoIbge: municipio.ibgeCode,
  };
}

function pleitoComBairros(
  consulta: ConsultaDaCandidata,
  municipio: MunicipalityProfile,
  comBairros: CandidateContest[],
): CandidateContest | RespostaFerramenta {
  const pedido = textoPreenchido(consulta.pleitoPedido);
  if (!pedido) return comBairros[comBairros.length - 1];
  const contest = resolverPleitoDaCandidata(consulta.dataset.contests, pedido);
  if (!contest) return { ok: false, motivo: motivoPleitoNaoEncontrado(consulta, pedido) };
  if (comBairros.some((item) => item.id === contest.id)) return contest;
  return semVotacao(
    fonteDaCandidata(consulta.dataset, contest),
    consulta.avisos,
    `${getContestLabel(contest)} não tem recorte por bairros em ${municipio.name}. Pleitos com bairros ali: ${comBairros.map(getContestLabel).join("; ")}.`,
    { ...resumoDoMunicipio(consulta, municipio), pleito: getContestLabel(contest) },
  );
}

function linhasDosBairros(consulta: ConsultaDaCandidata, contest: CandidateContest, ibgeCode: string) {
  const ordenados = getBairros(contest, ibgeCode) ?? [];
  const comPosicao = ordenados.map((linha, indice) => ({
    posicaoNoMunicipio: indice + 1,
    bairro: linha.bairro,
    votos: linha.votos,
  }));
  return consulta.ordem === "menores" ? [...comPosicao].reverse() : comPosicao;
}

function avisosDosBairros(consulta: ConsultaDaCandidata, contest: CandidateContest) {
  consulta.avisos.push(
    "O bairro é o do LOCAL DE VOTAÇÃO onde o voto foi apurado, não o endereço de quem votou; e é a soma dos locais daquele bairro, não um polígono.",
  );
  const semLocal = contest.votosSemLocalDeVotacao;
  if (semLocal > 0) {
    consulta.avisos.push(
      `${semLocal} ${plural(semLocal, "voto dela não tem", "votos dela não têm")} local de votação identificado neste pleito e ${plural(semLocal, "não entra", "não entram")} em bairro nenhum.`,
    );
  }
}

export function votacaoPorBairros(
  consulta: ConsultaDaCandidata,
  municipio: MunicipalityProfile,
): RespostaFerramenta {
  const { dataset, avisos } = consulta;
  const comBairros = listContestsComBairros(dataset, municipio.ibgeCode);
  if (comBairros.length === 0) {
    return semVotacao(
      fonteDaCandidata(dataset, null),
      avisos,
      `Nenhum pleito da trajetória de ${consulta.candidata} tem recorte por bairros em ${municipio.name}. O recorte submunicipal só existe onde a votação por seção casa com o cadastro de locais do TSE.`,
      resumoDoMunicipio(consulta, municipio),
    );
  }
  const contest = pleitoComBairros(consulta, municipio, comBairros);
  if ("ok" in contest) return contest;

  const linhas = linhasDosBairros(consulta, contest, municipio.ibgeCode);
  avisosDosBairros(consulta, contest);
  return {
    ok: true,
    tipo: "votacao_da_candidata",
    total: linhas.length,
    dados: truncar(linhas, consulta.limite, avisos, "bairros"),
    fonte: fonteDaCandidata(dataset, contest),
    avisos,
    resumo: {
      ...resumoDoMunicipio(consulta, municipio),
      pleito: getContestLabel(contest),
      ano: contest.electionYear,
      cargo: contest.officeName,
      bairrosComVoto: linhas.length,
      votosNoMunicipio: contest.municipios[municipio.ibgeCode]?.votos ?? null,
      pleitosComBairros: comBairros.map(getContestLabel).join("; "),
      temVotoApurado: linhas.length > 0,
      ordem: consulta.ordem,
    },
  };
}

export function votacaoNoMunicipio(
  consulta: ConsultaDaCandidata,
  municipio: MunicipalityProfile,
): RespostaFerramenta {
  const { dataset, avisos, porId } = consulta;
  const destaques = getMunicipioDestaques(dataset, municipio.ibgeCode);
  if (destaques.length === 0) {
    return semVotacao(
      fonteDaCandidata(dataset, null),
      avisos,
      `Não há votação de ${consulta.candidata} apurada em ${municipio.name} em nenhum pleito da trajetória. "Sem voto apurado" não é "zero voto": o município simplesmente não aparece na apuração dela.`,
      resumoDoMunicipio(consulta, municipio),
    );
  }
  if (destaques.length > 1) {
    avisos.push(
      `Os ${destaques.length} números abaixo são de disputas diferentes (uma municipal, uma estadual/federal): não se somam nem se comparam entre si.`,
    );
  }
  return {
    ok: true,
    tipo: "votacao_da_candidata",
    total: destaques.length,
    dados: destaques.map((destaque) => ({
      codigoIbge: municipio.ibgeCode,
      municipio: municipio.name,
      pleitoId: destaque.contestId,
      pleito: porId.has(destaque.contestId)
        ? getContestLabel(porId.get(destaque.contestId) as CandidateContest)
        : destaque.contestId,
      ano: destaque.electionYear,
      cargo: destaque.officeName,
      turno: destaque.round,
      universo: destaque.municipal ? "municipal" : "estadual/federal",
      votos: destaque.votos,
      percentualValidos: destaque.percentualValidos,
      posicaoNoMunicipio: destaque.posicaoNoMunicipio,
      candidaturasComVoto: destaque.candidaturasComVoto,
    })),
    fonte: fonteDaCandidata(dataset, porId.get(destaques[0].contestId) ?? null),
    avisos,
    resumo: {
      ...resumoDoMunicipio(consulta, municipio),
      leitura: "eleição mais recente de cada universo de disputa",
      temVotoApurado: true,
    },
  };
}

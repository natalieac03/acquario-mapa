/**
 * Ferramenta `resultado_eleicao`: votação de um candidato por município num pleito
 * do histórico do TSE.
 *
 * - Pleitos do mais recente para o mais antigo: ano, turno (2º turno é o resultado
 *   final) e cargo, a leitura do painel de eleições. Sem `pleito`, todos casam; o
 *   candidato é procurado no primeiro (mais recente) em que aparece.
 * - Histórico ainda não gerado: declara a indisponibilidade em vez de responder com
 *   números que não existem. Modelo null só ocorre com snapshot placeholder.
 * - Motor do painel de eleições: participação = votos do candidato sobre os votos
 *   VÁLIDOS do município, exatamente como o mapa pinta.
 */
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  RespostaFerramenta,
} from "../../../types/agent";
import type { ElectionDataset, ElectionModel } from "../../../types/elections";
import { ALL_ANALYSIS_BANDS } from "../../analysis/index.ts";
import { buildElectionModel, isElectionDatasetPendente } from "../../elections/index.ts";
import { normalizeSearchText } from "../../search.ts";
import {
  MOTIVO_HISTORICO_PENDENTE,
  MOTIVO_HISTORICO_SEM_MODELO,
  plural,
  truncar,
} from "../avisos.ts";
import { arredondar } from "../comum.ts";
import {
  direcaoDaOrdem,
  resolverLimite,
  resolverOrdem,
  resolverRecorteDeMunicipios,
  textoPreenchido,
} from "../resolvers.ts";

type Pleito = ElectionDataset["contests"][number];
type Candidato = Pleito["candidates"][number];

function pleitosOrdenados(eleicoes: ElectionDataset) {
  return eleicoes.contests.slice().sort(
    (a, b) =>
      b.electionYear - a.electionYear ||
      b.round - a.round ||
      a.officeCode - b.officeCode,
  );
}

function rotuloDoPleito(pleito: Pleito) {
  return `${pleito.electionYear} · ${pleito.officeName} · ${pleito.round}º turno`;
}

function candidatoCombina(
  candidato: { number: string; ballotName: string; fullName: string },
  alvo: string,
) {
  if (candidato.number === alvo) return true;
  const urna = normalizeSearchText(candidato.ballotName);
  const completo = normalizeSearchText(candidato.fullName);
  return (
    urna === alvo ||
    completo === alvo ||
    urna.startsWith(alvo) ||
    completo.startsWith(alvo) ||
    urna.includes(alvo) ||
    completo.includes(alvo)
  );
}

function filtrarPleitos(ordenados: Pleito[], termo: unknown): Pleito[] | RespostaFerramenta {
  const preenchido = textoPreenchido(termo);
  if (!preenchido) return ordenados;
  const bruto = preenchido.trim();
  const termosPleito = normalizeSearchText(bruto).split(" ").filter(Boolean);
  const pleitos = ordenados.filter((pleito) => {
    if (pleito.id === bruto) return true;
    const rotulo = normalizeSearchText(
      `${pleito.electionYear} ${pleito.officeName} ${pleito.round} turno ${pleito.id}`,
    );
    return termosPleito.every((parte) => rotulo.includes(parte));
  });
  if (pleitos.length > 0) return pleitos;
  return {
    ok: false,
    motivo: `Pleito não encontrado: "${bruto}". Disponíveis: ${ordenados.map((pleito) => `${pleito.electionYear} ${pleito.officeName} ${pleito.round}º turno`).join("; ")}.`,
  };
}

function encontrarCandidato(
  pleitos: Pleito[],
  termo: string,
  avisos: string[],
): { pleito: Pleito; candidato: Candidato } | RespostaFerramenta {
  const alvo = normalizeSearchText(termo) || termo;
  const pleito = pleitos.find((item) => item.candidates.some((c) => candidatoCombina(c, alvo)));
  if (!pleito) {
    const disponiveis = pleitos[0].candidates
      .slice(0, 12)
      .map((item) => `${item.ballotName} (${item.party})`)
      .join(", ");
    return {
      ok: false,
      motivo: `Candidato "${termo}" não encontrado nos pleitos consultados. Em ${pleitos[0].electionYear} · ${pleitos[0].officeName} · ${pleitos[0].round}º turno existem, por exemplo: ${disponiveis}.`,
    };
  }
  const candidato = pleito.candidates.find((item) => candidatoCombina(item, alvo))!;
  if (normalizeSearchText(candidato.ballotName) !== alvo && candidato.number !== termo) {
    avisos.push(`Interpretei "${termo}" como ${candidato.ballotName} (${candidato.party}).`);
  }
  return { pleito, candidato };
}

function avisarSemApuracao(modelo: ElectionModel, avisos: string[]) {
  const semApuracao = modelo.allItems.filter((item) => item.validVotes === 0);
  if (semApuracao.length === 0) return;
  avisos.push(
    `${semApuracao.length} ${plural(semApuracao.length, "município não tem", "municípios não têm")} resultado apurado neste pleito e ${plural(semApuracao.length, "aparece", "aparecem")} com 0 votos e 0% — mesmo comportamento do mapa.`,
  );
}

function resumoDoCandidato(modelo: ElectionModel, pleito: Pleito, candidato: Candidato) {
  return {
    candidato: candidato.ballotName,
    nomeCompleto: candidato.fullName,
    numero: candidato.number,
    partido: candidato.party,
    pleito: rotuloDoPleito(pleito),
    votosNoEstado: candidato.stateVotes,
    participacaoEstadoPct: arredondar(candidato.stateSharePct),
    posicaoEstadual: candidato.stateRank,
    municipiosVencidos: candidato.municipalitiesWon,
    votosValidosEstado: pleito.stateValidVotes,
    melhorMunicipio: modelo.bestMunicipality
      ? {
          municipio: modelo.bestMunicipality.municipality.name,
          participacaoPct: arredondar(modelo.bestMunicipality.sharePct),
        }
      : null,
  };
}

export async function executarResultadoEleicao(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  const avisos: string[] = [];
  const eleicoes = contexto.eleicoes;
  if (isElectionDatasetPendente(eleicoes)) return { ok: false, motivo: MOTIVO_HISTORICO_PENDENTE };
  const pleitos = filtrarPleitos(pleitosOrdenados(eleicoes), argumentos.pleito);
  if (!Array.isArray(pleitos)) return pleitos;
  const encontrado = encontrarCandidato(pleitos, String(argumentos.candidato).trim(), avisos);
  if ("ok" in encontrado) return encontrado;
  const { pleito, candidato } = encontrado;

  const ordem = resolverOrdem(argumentos.ordem);
  const modelo = buildElectionModel(eleicoes, contexto.municipios, {
    contestId: pleito.id,
    candidateId: candidato.id,
    metricId: "share",
    comparisonContestId: pleito.id,
    comparisonCandidateId: null,
    activeBands: [...ALL_ANALYSIS_BANDS],
    sortDirection: direcaoDaOrdem(ordem),
  });
  if (modelo === null) return { ok: false, motivo: MOTIVO_HISTORICO_SEM_MODELO };

  let itens = modelo.filteredItems;
  const filtro = resolverRecorteDeMunicipios(contexto, argumentos.municipios, avisos);
  if (filtro && "falha" in filtro) return filtro.falha;
  if (filtro) itens = itens.filter((item) => filtro.codigos.has(item.municipality.ibgeCode));
  avisarSemApuracao(modelo, avisos);

  const recorte = truncar(itens, resolverLimite(argumentos.limite), avisos, "municípios");
  return {
    ok: true,
    tipo: "resultado_eleicao",
    total: itens.length,
    dados: recorte.map((item) => ({
      posicaoEstado: item.rank,
      codigoIbge: item.municipality.ibgeCode,
      municipio: item.municipality.name,
      votos: item.votes,
      votosValidosMunicipio: item.validVotes,
      participacaoPct: arredondar(item.sharePct),
      liderouMunicipio: item.winner,
      eleitorado2026: item.municipality.electorate,
    })),
    fonte: {
      descricao: `${eleicoes.metadata.source} — ${eleicoes.metadata.dataset}`,
      ano: pleito.electionYear,
      pleito: rotuloDoPleito(pleito),
      url: eleicoes.metadata.sourceUrl,
    },
    avisos,
    resumo: { ...resumoDoCandidato(modelo, pleito, candidato), ordem },
  };
}

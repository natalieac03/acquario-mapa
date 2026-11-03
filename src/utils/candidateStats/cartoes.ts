/**
 * Cartões de resumo de um pleito (rótulo, valor e nota), já como TEXTO formatado.
 * Mora aqui porque há dois consumidores (a tela ContestCards e o sumário do relatório)
 * e a régua não pode divergir: prefeita e vereadora dão cartões da cidade, cargo
 * estadual/federal dá leitura estadual. Ausência sempre vira travessão.
 */
import type { CandidateContest } from "../../types/candidate/index.ts";
import { formatInteger, formatPercent } from "../electorate.ts";
import { getMunicipalScope, pctValidosNoEstado } from "./carreira.ts";

export type ContestCard = { titulo: string; valor: string; nota: string };

export function buildContestCards(contest: CandidateContest): ContestCard[] {
  const escopo = getMunicipalScope(contest);
  if (escopo) {
    return [
      {
        titulo: `Votos em ${escopo.nome}`,
        valor: formatInteger(escopo.votos),
        nota: "votos nominais apurados na cidade",
      },
      {
        titulo: "Posição na cidade",
        valor:
          escopo.posicaoNoMunicipio !== null
            ? `${escopo.posicaoNoMunicipio}º`
            : "—",
        nota: `de ${formatInteger(escopo.candidaturasComVoto)} candidaturas com voto`,
      },
      {
        titulo: "% dos válidos",
        valor:
          escopo.percentualValidos !== null
            ? formatPercent(escopo.percentualValidos)
            : "—",
        nota:
          escopo.percentualValidos !== null
            ? `sobre ${formatInteger(escopo.validos)} votos válidos`
            : "sem total de válidos apurado",
      },
    ];
  }

  const pctEstado = pctValidosNoEstado(contest);
  return [
    {
      titulo: "Votos no estado",
      valor: formatInteger(contest.votosNoEstado),
      nota: `em ${formatInteger(contest.municipiosComVoto)} municípios com voto`,
    },
    {
      titulo: "Posição no pleito",
      valor:
        contest.posicaoNoEstado !== null ? `${contest.posicaoNoEstado}º` : "—",
      nota: `de ${formatInteger(contest.candidaturasNoPleito)} candidaturas do cargo`,
    },
    {
      titulo: "% dos válidos no estado",
      valor: pctEstado !== null ? formatPercent(pctEstado) : "—",
      nota: "sobre os válidos dos municípios onde teve voto",
    },
    {
      titulo: "Concentração top 5",
      valor: formatPercent(contest.concentracaoPercentual.top5),
      nota: `top 10 ${formatPercent(contest.concentracaoPercentual.top10)} · top 20 ${formatPercent(contest.concentracaoPercentual.top20)}`,
    },
  ];
}

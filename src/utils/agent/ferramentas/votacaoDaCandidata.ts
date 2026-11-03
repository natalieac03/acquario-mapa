/**
 * Ferramenta `votacao_da_candidata`: votação da candidatura em foco em quatro
 * leituras (trajetória, bairros de um município, destaques de um município citado
 * sem pleito e ranking municipal de um pleito). O município é opcional em
 * "municipios" e obrigatório em "bairros".
 */
import { ESTADO } from "../../../config/estado.ts";
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  RespostaFerramenta,
} from "../../../types/agent";
import { isCandidatePendente } from "../../candidate.ts";
import { MOTIVO_TRAJETORIA_AUSENTE, MOTIVO_TRAJETORIA_PENDENTE } from "../avisos.ts";
import {
  resolverLimite,
  resolverMunicipioDoArgumento,
  resolverOrdem,
  textoPreenchido,
} from "../resolvers.ts";
import {
  nomeDaCandidata,
  type ConsultaDaCandidata,
  type RecorteDaCandidata,
} from "./candidata.ts";
import { votacaoNoRanking } from "./rankingDaCandidata.ts";
import {
  votacaoNaTrajetoria,
  votacaoNoMunicipio,
  votacaoPorBairros,
} from "./recortesDaCandidata.ts";

function resolverRecorte(valor: unknown): RecorteDaCandidata {
  return valor === "bairros" || valor === "trajetoria" ? valor : "municipios";
}

export async function executarVotacaoDaCandidata(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  const dataset = contexto.trajetoriaCandidata;
  if (!dataset) return { ok: false, motivo: MOTIVO_TRAJETORIA_AUSENTE };
  if (isCandidatePendente(dataset)) return { ok: false, motivo: MOTIVO_TRAJETORIA_PENDENTE };

  const consulta: ConsultaDaCandidata = {
    dataset,
    candidata: nomeDaCandidata(dataset),
    recorte: resolverRecorte(argumentos.recorte),
    ordem: resolverOrdem(argumentos.ordem),
    limite: resolverLimite(argumentos.limite),
    avisos: [],
    porId: new Map(dataset.contests.map((contest) => [contest.id, contest])),
    municipio: null,
    pleitoPedido: argumentos.pleito,
  };
  if (consulta.recorte === "trajetoria") return votacaoNaTrajetoria(consulta);

  const termo = textoPreenchido(argumentos.municipio);
  const resolvido = termo ? resolverMunicipioDoArgumento(contexto, termo, consulta.avisos) : null;
  if (resolvido && "falha" in resolvido) return resolvido.falha;
  const municipio = resolvido?.municipio ?? null;

  if (consulta.recorte === "bairros") {
    if (!municipio) {
      return {
        ok: false,
        motivo:
          `O recorte por bairros precisa do argumento "municipio" — o recorte submunicipal sempre olha uma cidade por vez (ex.: ${ESTADO.capital.nome}).`,
      };
    }
    return votacaoPorBairros(consulta, municipio);
  }
  if (municipio && !textoPreenchido(argumentos.pleito)) return votacaoNoMunicipio(consulta, municipio);
  return votacaoNoRanking({ ...consulta, municipio }, contexto, argumentos.metrica);
}

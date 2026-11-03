/**
 * Motor de consultas do agente. O modelo NUNCA calcula: escolhe ferramenta e
 * argumentos, e o cálculo reaproveita os motores do mapa (`buildAnalysisModel`,
 * `buildSpectrumModel`, `buildPollingModel`, `buildElectionModel`,
 * `buildRegistrationModel`), sem nada recalculado aqui, nem a ordenação dos
 * rankings. O contrato dos argumentos vem de `shared/agent-tools.json`, o mesmo
 * arquivo lido pelo backend.
 *
 * - EXECUTORES é indexado pelo nome declarado no contrato; `agentTools.test.ts`
 *   compara as duas listas nos dois sentidos (declarada sem implementação, ou o
 *   contrário, reprova a suíte).
 * - `executarFerramenta` valida os argumentos contra o esquema e executa. NUNCA
 *   lança: tool desconhecida, sem implementação, argumento inválido ou falha
 *   inesperada viram `{ ok: false, motivo }`.
 */
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  RespostaFerramenta,
} from "../../types/agent";
import {
  FERRAMENTAS_AGENTE,
  obterDefinicaoFerramenta,
  validarArgumentos,
} from "./contrato.ts";
import { executarCadastrosAgregados } from "./ferramentas/cadastrosAgregados.ts";
import { executarCompararMunicipios } from "./ferramentas/compararMunicipios.ts";
import { executarEspectroMunicipios } from "./ferramentas/espectroMunicipios.ts";
import { executarEspectroSubmunicipal } from "./ferramentas/espectroSubmunicipal.ts";
import { executarPerfilMunicipio } from "./ferramentas/perfilMunicipio.ts";
import { executarRankingIndicador } from "./ferramentas/rankingIndicador.ts";
import { executarResultadoEleicao } from "./ferramentas/resultadoEleicao.ts";
import { executarVotacaoDaCandidata } from "./ferramentas/votacaoDaCandidata.ts";

export {
  FERRAMENTAS_AGENTE,
  K_ANONIMATO_MINIMO,
  LIMITE_MAXIMO_LINHAS,
  obterDefinicaoFerramenta,
  validarArgumentos,
  VERSAO_CONTRATO_FERRAMENTAS,
} from "./contrato.ts";
export { criarContextoAgente, type EntradaContextoAgente } from "./contexto.ts";
export {
  resolverMunicipio,
  resolverPleito,
  resolverPleitoDaCandidata,
  type MunicipioResolvido,
} from "./resolvers.ts";

type ExecutorFerramenta = (
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
) => Promise<RespostaFerramenta>;

const EXECUTORES: Record<string, ExecutorFerramenta> = {
  ranking_indicador: executarRankingIndicador,
  perfil_municipio: executarPerfilMunicipio,
  espectro_municipios: executarEspectroMunicipios,
  espectro_submunicipal: executarEspectroSubmunicipal,
  resultado_eleicao: executarResultadoEleicao,
  comparar_municipios: executarCompararMunicipios,
  votacao_da_candidata: executarVotacaoDaCandidata,
  cadastros_agregados: executarCadastrosAgregados,
};

export const NOMES_FERRAMENTAS_IMPLEMENTADAS = Object.keys(EXECUTORES);

function conferirChamada(nome: string, argumentos: unknown): string | null {
  const definicao = obterDefinicaoFerramenta(nome);
  if (!definicao) {
    return `Ferramenta desconhecida: "${nome}". Disponíveis: ${FERRAMENTAS_AGENTE.map((ferramenta) => ferramenta.name).join(", ")}.`;
  }
  if (!Object.hasOwn(EXECUTORES, nome)) {
    return `A ferramenta "${nome}" está declarada no contrato mas não tem implementação nesta versão.`;
  }
  if (argumentos !== undefined && argumentos !== null && (typeof argumentos !== "object" || Array.isArray(argumentos))) {
    return `Argumentos de "${nome}" deveriam ser um objeto JSON.`;
  }
  const erros = validarArgumentos(definicao.parameters, argumentos ?? {});
  return erros.length > 0 ? `Argumentos inválidos para "${nome}": ${erros.join("; ")}.` : null;
}

export async function executarFerramenta(
  nome: string,
  argumentos: unknown,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  try {
    const motivo = conferirChamada(nome, argumentos);
    if (motivo) return { ok: false, motivo };
    return await EXECUTORES[nome]((argumentos ?? {}) as ArgumentosFerramenta, contexto);
  } catch (erro) {
    return {
      ok: false,
      motivo: `Falha ao executar "${nome}": ${erro instanceof Error ? erro.message : String(erro)}.`,
    };
  }
}

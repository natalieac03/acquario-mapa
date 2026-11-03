/**
 * Resolução dos argumentos do modelo: ordem, limite, textos, municípios e pleitos.
 *
 * - Texto vazio ou ausente vira null.
 * - Município por código IBGE, código TSE ou nome (sem acento e parcial, a mesma
 *   busca da barra do mapa); casamento aproximado é marcado e avisado. Recorte por
 *   lista: sem lista, null; lista sem nenhum município reconhecido, falha.
 * - Pleito por identificador ("elections:2022-3-2", "2022-3-2", "2024-11-1") ou
 *   texto livre ("2022 governador 2º turno"): o primeiro cujo rótulo casa com todas
 *   as palavras; sem termo, o mais recente. A trajetória da candidata é lida do
 *   mais recente para o mais antigo.
 * - Termo tolera o feminino (o TSE grava "Deputado Federal", a pergunta vem
 *   "deputada federal") cortando a última letra, só em palavras. Número casa só
 *   com um número INTEIRO do rótulo: "2" (de "2º turno") não casa em "2022".
 */
import { ESTADO } from "../../config/estado.ts";
import type { AnalysisSortDirection } from "../../types/analysis";
import type { ContextoAgente, OrdemFerramenta, RespostaFerramenta } from "../../types/agent";
import type { CandidateContest } from "../../types/candidate/index.ts";
import type { MunicipalityProfile } from "../../types/electorate";
import type { SpectrumSourceContest } from "../../types/spectrum";
import { getPollingContestId } from "../pollingPlaces/index.ts";
import { normalizeSearchText, searchMunicipalities } from "../search.ts";
import { getSpectrumContestLabel } from "../spectrum/index.ts";
import { LIMITE_MAXIMO_LINHAS, LIMITE_PADRAO_LINHAS } from "./contrato.ts";

export type Falha = { falha: RespostaFerramenta };

export function resolverOrdem(valor: unknown): OrdemFerramenta {
  return valor === "menores" ? "menores" : "maiores";
}

export function direcaoDaOrdem(ordem: OrdemFerramenta): AnalysisSortDirection {
  return ordem === "menores" ? "asc" : "desc";
}

export function resolverLimite(valor: unknown) {
  const numero =
    typeof valor === "number" && Number.isFinite(valor)
      ? Math.floor(valor)
      : LIMITE_PADRAO_LINHAS;
  return Math.max(1, Math.min(LIMITE_MAXIMO_LINHAS, numero));
}

export function textoPreenchido(valor: unknown) {
  return typeof valor === "string" && valor.trim() ? valor : null;
}

export type MunicipioResolvido = {
  municipio: MunicipalityProfile;
  aproximado: boolean;
};

function porCodigo(contexto: ContextoAgente, codigo: string): MunicipioResolvido | null {
  const encontrado =
    contexto.municipios.find((municipio) => municipio.ibgeCode === codigo) ??
    contexto.municipios.find((municipio) => municipio.tseCode === codigo);
  return encontrado ? { municipio: encontrado, aproximado: false } : null;
}

export function resolverMunicipio(
  contexto: ContextoAgente,
  termo: string,
): MunicipioResolvido | null {
  const bruto = termo.trim();
  if (!bruto) return null;
  if (/^\d+$/.test(bruto)) return porCodigo(contexto, bruto);

  const alvo = normalizeSearchText(bruto);
  const exato = contexto.municipios.find(
    (municipio) => normalizeSearchText(municipio.name) === alvo,
  );
  if (exato) return { municipio: exato, aproximado: false };

  const [melhor] = searchMunicipalities(
    bruto,
    contexto.municipios.map((municipio) => ({
      id: municipio.ibgeCode,
      name: municipio.name,
      electorate: municipio.electorate,
    })),
    1,
  );
  if (!melhor) return null;
  const encontrado = contexto.municipios.find(
    (municipio) => municipio.ibgeCode === melhor.id,
  );
  return encontrado ? { municipio: encontrado, aproximado: true } : null;
}

export function resolverMunicipioDoArgumento(
  contexto: ContextoAgente,
  termo: string,
  avisos: string[],
): { municipio: MunicipalityProfile } | Falha {
  const resolvido = resolverMunicipio(contexto, termo);
  if (!resolvido) {
    return { falha: { ok: false, motivo: `Município não encontrado ${ESTADO.em}: "${termo}".` } };
  }
  if (resolvido.aproximado) {
    avisos.push(`Interpretei "${termo}" como ${resolvido.municipio.name}.`);
  }
  return { municipio: resolvido.municipio };
}

export function resolverListaMunicipios(
  contexto: ContextoAgente,
  termos: string[],
  avisos: string[],
) {
  const encontrados: MunicipalityProfile[] = [];
  const naoEncontrados: string[] = [];
  for (const termo of termos) {
    const resolvido = resolverMunicipio(contexto, termo);
    if (!resolvido) {
      naoEncontrados.push(termo);
      continue;
    }
    if (resolvido.aproximado) {
      avisos.push(`Interpretei "${termo}" como ${resolvido.municipio.name}.`);
    }
    if (!encontrados.some((municipio) => municipio.ibgeCode === resolvido.municipio.ibgeCode)) {
      encontrados.push(resolvido.municipio);
    }
  }
  if (naoEncontrados.length > 0) {
    avisos.push(
      `Município não encontrado ${ESTADO.em}: ${naoEncontrados.join(", ")}.`,
    );
  }
  return {
    municipios: encontrados,
    codigos: new Set(encontrados.map((municipio) => municipio.ibgeCode)),
    naoEncontrados,
  };
}

export function resolverRecorteDeMunicipios(
  contexto: ContextoAgente,
  municipios: unknown,
  avisos: string[],
): ReturnType<typeof resolverListaMunicipios> | Falha | null {
  if (!Array.isArray(municipios)) return null;
  const termos = municipios as string[];
  const filtro = resolverListaMunicipios(contexto, termos, avisos);
  if (filtro.municipios.length > 0) return filtro;
  return {
    falha: {
      ok: false,
      motivo: `Nenhum município ${ESTADO.de} foi reconhecido em: ${termos.join(", ")}.`,
    },
  };
}

function combinaTermoDePleito(rotulo: string, termo: string) {
  if (/^\d+$/.test(termo)) return rotulo.split(/[^\d]+/).includes(termo);
  if (rotulo.includes(termo)) return true;
  if (termo.length < 4) return false;
  const raiz = termo.slice(0, -1);
  return rotulo.includes(`${raiz}o`) || rotulo.includes(raiz);
}

function buscarPorTexto<T>(pleitos: T[], bruto: string, rotuloDe: (pleito: T) => string) {
  const termos = normalizeSearchText(bruto).split(" ").filter(Boolean);
  if (termos.length === 0) return pleitos[0];
  return (
    pleitos.find((pleito) => {
      const rotulo = normalizeSearchText(rotuloDe(pleito));
      return termos.every((parte) => combinaTermoDePleito(rotulo, parte));
    }) ?? null
  );
}

export function resolverPleito(
  pleitos: SpectrumSourceContest[],
  termo?: unknown,
): SpectrumSourceContest | null {
  if (pleitos.length === 0) return null;
  if (typeof termo !== "string" || !termo.trim()) return pleitos[0];
  const bruto = termo.trim();
  const porId = pleitos.find(
    (pleito) => pleito.id === bruto || getPollingContestId(pleito) === bruto,
  );
  if (porId) return porId;
  return buscarPorTexto(
    pleitos,
    bruto,
    (pleito) =>
      `${pleito.electionYear} ${pleito.officeName} ${pleito.round} turno ${getPollingContestId(pleito)}`,
  );
}

export function motivoPleitoDoEspectro(contexto: ContextoAgente, termo: unknown) {
  return typeof termo === "string" && termo.trim()
    ? `Pleito não encontrado: "${termo}". Disponíveis: ${contexto.pleitos.map(getSpectrumContestLabel).join("; ")}.`
    : "Nenhum pleito disponível para o índice ideológico.";
}

export function pleitosDaCandidataOrdenados(contests: CandidateContest[]) {
  return [...contests].sort(
    (a, b) =>
      b.electionYear - a.electionYear ||
      b.round - a.round ||
      a.officeCode - b.officeCode,
  );
}

export function resolverPleitoDaCandidata(
  contests: CandidateContest[],
  termo?: unknown,
): CandidateContest | null {
  const ordenados = pleitosDaCandidataOrdenados(contests);
  if (ordenados.length === 0) return null;
  if (typeof termo !== "string" || !termo.trim()) return ordenados[0];
  const bruto = termo.trim();
  const porId = ordenados.find((contest) => contest.id === bruto);
  if (porId) return porId;
  return buscarPorTexto(
    ordenados,
    bruto,
    (contest) => `${contest.electionYear} ${contest.officeName} ${contest.round} turno ${contest.id}`,
  );
}

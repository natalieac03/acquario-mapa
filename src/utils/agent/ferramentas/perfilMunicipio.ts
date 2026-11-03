/**
 * Ferramenta `perfil_municipio`: indicadores da aba Análise, eleitorado, locais de
 * votação e índice ideológico do município no pleito mais recente (null, com
 * aviso, quando não há pleito).
 */
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  RespostaFerramenta,
} from "../../../types/agent";
import type { MunicipalityProfile } from "../../../types/electorate";
import { getSpectrumContestLabel } from "../../spectrum/index.ts";
import {
  arredondar,
  descreverIndicadores,
  obterModeloEspectro,
  rotuloBlocoDoIndice,
} from "../comum.ts";
import { resumirLocaisDoMunicipio } from "../locais.ts";
import { resolverMunicipioDoArgumento, resolverPleito } from "../resolvers.ts";

function espectroDoMunicipio(
  contexto: ContextoAgente,
  municipio: MunicipalityProfile,
  avisos: string[],
): Record<string, unknown> | null {
  const pleito = resolverPleito(contexto.pleitos);
  if (!pleito) {
    avisos.push("Nenhum pleito disponível para calcular o índice ideológico.");
    return null;
  }
  const modelo = obterModeloEspectro(contexto, pleito);
  const item = modelo.allItems.find(
    (candidato) => candidato.municipality.ibgeCode === municipio.ibgeCode,
  );
  if (!item) return null;
  if (item.index === null) {
    avisos.push(
      `Nenhum voto de ${municipio.name} em ${getSpectrumContestLabel(pleito)} caiu em partido com nota na onda ${modelo.wave.year}: o índice ideológico fica null.`,
    );
  }
  const semIndice = item.index === null;
  return {
    pleito: getSpectrumContestLabel(pleito),
    ondaSurvey: modelo.wave.year,
    indice: arredondar(item.index),
    bloco: rotuloBlocoDoIndice(item.index, contexto.registroPartidos),
    posicaoEstado: item.rank > 0 ? item.rank : null,
    esquerdaPct: semIndice ? null : arredondar(item.blockSharePct.left),
    centroPct: semIndice ? null : arredondar(item.blockSharePct.center),
    direitaPct: semIndice ? null : arredondar(item.blockSharePct.right),
    coberturaPct: arredondar(item.coveragePct),
    votosTotais: item.totalVotes,
    votosComNota: item.scoredVotes,
    partidoMaisVotado: item.leadingPartyCode || null,
  };
}

function eleitoradoDoMunicipio(municipio: MunicipalityProfile) {
  return {
    total: municipio.electorate,
    participacaoEstadoPct: arredondar(municipio.stateSharePct),
    posicaoEstado: municipio.stateRank,
    zonasEleitorais: municipio.zoneCount,
    biometriaPct: arredondar(municipio.biometricsPct),
    faixaEtariaMaisNumerosa: {
      rotulo: municipio.topAgeGroup.label,
      eleitores: municipio.topAgeGroup.electorate,
      percentual: arredondar(municipio.topAgeGroup.percentage),
    },
    mulheres: municipio.gender.female,
    homens: municipio.gender.male,
    nomeSocial: municipio.socialName,
    deficienciaCadastrada: municipio.registeredDisability,
  };
}

export async function executarPerfilMunicipio(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  const avisos: string[] = [];
  const resolvido = resolverMunicipioDoArgumento(contexto, String(argumentos.municipio), avisos);
  if ("falha" in resolvido) return resolvido.falha;
  const municipio = resolvido.municipio;
  const indicadores = descreverIndicadores(contexto, municipio);
  const semDado = indicadores.filter((item) => item.valor === null);
  if (semDado.length > 0) {
    avisos.push(
      `Sem dado publicado (valor null, nunca zero): ${semDado.map((item) => item.rotulo).join(", ")}.`,
    );
  }
  const espectro = espectroDoMunicipio(contexto, municipio, avisos);
  const locais = await resumirLocaisDoMunicipio(contexto, municipio, avisos);

  return {
    ok: true,
    tipo: "perfil_municipio",
    total: 1,
    dados: [
      {
        codigoIbge: municipio.ibgeCode,
        codigoTse: municipio.tseCode,
        municipio: municipio.name,
        eleitorado: eleitoradoDoMunicipio(municipio),
        indicadores,
        espectro,
        locaisVotacao: locais,
      },
    ],
    fonte: {
      descricao: `${contexto.fonteEleitorado}; indicadores socioeconômicos e etários do IBGE (ano de referência por indicador)`,
      ano: contexto.anoEleitorado,
    },
    avisos,
  };
}

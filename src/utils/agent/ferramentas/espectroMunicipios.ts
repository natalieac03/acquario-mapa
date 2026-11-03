/**
 * Ferramenta `espectro_municipios`: índice ideológico e blocos por município num
 * pleito, pelo mesmo modelo do espectro do mapa. O recorte por municípios filtra
 * linhas; município sem índice e cobertura estadual abaixo de 90% saem em aviso.
 */
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  RespostaFerramenta,
} from "../../../types/agent";
import type { PartySpectrumRegistry, SpectrumModel } from "../../../types/spectrum";
import { getSpectrumContestLabel } from "../../spectrum/index.ts";
import { plural, truncar } from "../avisos.ts";
import {
  arredondar,
  fonteEspectro,
  obterModeloEspectro,
  percentuaisDosBlocos,
  rotuloBlocoDoIndice,
} from "../comum.ts";
import {
  motivoPleitoDoEspectro,
  resolverLimite,
  resolverOrdem,
  resolverPleito,
  resolverRecorteDeMunicipios,
} from "../resolvers.ts";

type ItemDoEspectro = SpectrumModel["filteredItems"][number];

function linhaDoEspectro(item: ItemDoEspectro, registro: PartySpectrumRegistry) {
  return {
    posicaoEstado: item.rank,
    codigoIbge: item.municipality.ibgeCode,
    municipio: item.municipality.name,
    indice: arredondar(item.index),
    bloco: rotuloBlocoDoIndice(item.index, registro),
    ...percentuaisDosBlocos(item.blockSharePct),
    coberturaPct: arredondar(item.coveragePct),
    votosTotais: item.totalVotes,
    votosComNota: item.scoredVotes,
    partidoMaisVotado: item.leadingPartyCode || null,
    eleitorado: item.municipality.electorate,
  };
}

function avisosDoModelo(modelo: SpectrumModel, avisos: string[]) {
  if (modelo.missingMunicipalityCount > 0) {
    avisos.push(
      `${modelo.missingMunicipalityCount} ${plural(modelo.missingMunicipalityCount, "município ficou", "municípios ficaram")} sem índice (nenhum voto em partido com nota na onda ${modelo.wave.year}): valor null, fora do ranking.`,
    );
  }
  if (modelo.stateCoveragePct < 90) {
    avisos.push(
      `Cobertura estadual de ${arredondar(modelo.stateCoveragePct)}% dos votos: o índice ignora os votos em siglas sem nota no survey.`,
    );
  }
}

export async function executarEspectroMunicipios(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  const avisos: string[] = [];
  const pleito = resolverPleito(contexto.pleitos, argumentos.pleito);
  if (!pleito) return { ok: false, motivo: motivoPleitoDoEspectro(contexto, argumentos.pleito) };
  const ordem = resolverOrdem(argumentos.ordem);
  const modelo = obterModeloEspectro(contexto, pleito, ordem);

  let itens = modelo.filteredItems;
  const filtro = resolverRecorteDeMunicipios(contexto, argumentos.municipios, avisos);
  if (filtro && "falha" in filtro) return filtro.falha;
  if (filtro) itens = itens.filter((item) => filtro.codigos.has(item.municipality.ibgeCode));
  avisosDoModelo(modelo, avisos);

  const recorte = truncar(itens, resolverLimite(argumentos.limite), avisos, "municípios");
  return {
    ok: true,
    tipo: "espectro_municipios",
    total: itens.length,
    dados: recorte.map((item) => linhaDoEspectro(item, contexto.registroPartidos)),
    fonte: fonteEspectro(pleito, modelo.wave.year),
    avisos,
    resumo: {
      pleito: getSpectrumContestLabel(pleito),
      ondaSurvey: modelo.wave.year,
      escala: "0 = extrema esquerda, 10 = extrema direita",
      indiceEstado: arredondar(modelo.stateIndex),
      blocoEstado: rotuloBlocoDoIndice(modelo.stateIndex, contexto.registroPartidos),
      esquerdaEstadoPct: arredondar(modelo.stateBlockSharePct.left),
      centroEstadoPct: arredondar(modelo.stateBlockSharePct.center),
      direitaEstadoPct: arredondar(modelo.stateBlockSharePct.right),
      coberturaEstadoPct: arredondar(modelo.stateCoveragePct),
      municipiosSemIndice: modelo.missingMunicipalityCount,
      ordem,
    },
  };
}

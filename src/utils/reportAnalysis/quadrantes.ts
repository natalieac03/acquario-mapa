/**
 * Matriz de quadrantes: os municípios divididos pelas medianas dos dois eixos; cada
 * quadrante é o par [indicador acima da mediana, % dos válidos acima da mediana].
 * Nome NEUTRO, descritivo do corte: nenhum quadrante se chama oportunidade, ameaça ou
 * prioridade, que é decisão de campanha, não leitura de dado. Os exemplos por quadrante
 * têm limite e são os de maior votação absoluta: a lista é ilustrativa, não um ranking.
 */
import type { IndicatorMetadata } from "../reportIndicators.ts";
import { mediana } from "../stats.ts";
import type { Par } from "./indicador.ts";

export type QuadrantId =
  | "indicadorAcimaVotacaoAcima"
  | "indicadorAcimaVotacaoAbaixo"
  | "indicadorAbaixoVotacaoAcima"
  | "indicadorAbaixoVotacaoAbaixo";

export type QuadrantMunicipality = {
  ibgeCode: string;
  nome: string;
  valorIndicador: number;
  percentualValidos: number;
  votos: number;
};

export type Quadrant = {
  id: QuadrantId;
  label: string;
  municipios: number;
  exemplos: QuadrantMunicipality[];
  limiteExemplos: number;
};

export type QuadrantAnalysis = {
  criterio: string;
  medianaIndicador: number;
  medianaPercentualValidos: number;
  quadrantes: Quadrant[];
};

const MAX_MUNICIPIOS_POR_QUADRANTE = 5;

const CRITERIO_QUADRANTES =
  "Quatro grupos formados pelo cruzamento das medianas dos dois eixos: a " +
  "mediana do indicador e a mediana do percentual dos válidos, ambas " +
  "calculadas sobre os municípios analisados. Valor igual à mediana entra no " +
  `lado “acima”. Cada grupo lista no máximo ${MAX_MUNICIPIOS_POR_QUADRANTE} ` +
  "municípios, os de maior votação absoluta.";

const ROTULO_QUADRANTE: Record<QuadrantId, [boolean, boolean]> = {
  indicadorAcimaVotacaoAcima: [true, true],
  indicadorAcimaVotacaoAbaixo: [true, false],
  indicadorAbaixoVotacaoAcima: [false, true],
  indicadorAbaixoVotacaoAbaixo: [false, false],
};

export function montarQuadrantes(
  pares: readonly Par[],
  indicator: IndicatorMetadata,
): QuadrantAnalysis | null {
  const medianaIndicador = mediana(pares.map((par) => par.valor));
  const medianaVotacao = mediana(pares.map((par) => par.y));
  if (medianaIndicador === null || medianaVotacao === null) return null;
  const nome = indicator.metric.label;

  const quadrantes = (
    Object.keys(ROTULO_QUADRANTE) as QuadrantId[]
  ).map((id): Quadrant => {
    const [indicadorAcima, votacaoAcima] = ROTULO_QUADRANTE[id];
    const dentro = pares.filter(
      (par) =>
        (par.valor >= medianaIndicador) === indicadorAcima &&
        (par.y >= medianaVotacao) === votacaoAcima,
    );
    const exemplos = [...dentro]
      .sort(
        (a, b) =>
          b.municipio.votos - a.municipio.votos ||
          a.municipio.nome.localeCompare(b.municipio.nome, "pt-BR"),
      )
      .slice(0, MAX_MUNICIPIOS_POR_QUADRANTE)
      .map((par) => ({
        ibgeCode: par.municipio.ibgeCode,
        nome: par.municipio.nome,
        valorIndicador: par.valor,
        percentualValidos: par.y,
        votos: par.municipio.votos,
      }));
    return {
      id,
      label:
        `${nome} ${indicadorAcima ? "igual ou acima" : "abaixo"} da mediana · ` +
        `percentual dos válidos ${votacaoAcima ? "igual ou acima" : "abaixo"} da mediana`,
      municipios: dentro.length,
      exemplos,
      limiteExemplos: MAX_MUNICIPIOS_POR_QUADRANTE,
    };
  });

  return {
    criterio: CRITERIO_QUADRANTES,
    medianaIndicador,
    medianaPercentualValidos: medianaVotacao,
    quadrantes,
  };
}

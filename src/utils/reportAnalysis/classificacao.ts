/**
 * Classificação da associação entre indicador e % dos válidos, publicada no relatório.
 * Classifica pelo SPEARMAN, não pelo Pearson: o catálogo tem contagens muito assimétricas
 * (eleitorado, população, PIB per capita) em que uma única capital domina o coeficiente
 * linear. Cortes sobre o módulo, convencionais em leitura exploratória de ciências sociais:
 *   |ρ| < 0,20 -> sem associação clara;  0,20 a 0,40 -> fraca;
 *   0,40 a 0,60 -> moderada;  >= 0,60 -> forte.
 * A intensidade fica "fraca" quando não há direção; o coeficiente é null sem amostra; o
 * critério vai por extenso no resultado, para o relatório publicar.
 * formatAssociationCoefficient (pt-BR, 2 casas) é exportada para quem renderiza escrever o
 * número do mesmo jeito que o texto de interpretação.
 */
export type AssociationDirection =
  | "positiva"
  | "negativa"
  | "sem associação clara";

export type AssociationStrength = "fraca" | "moderada" | "forte";

export type AssociationClassification = {
  direction: AssociationDirection;
  strength: AssociationStrength;
  label: string;
  coeficiente: number | null;
  criterio: string;
};

const CORTE_SEM_ASSOCIACAO = 0.2;

const CORTE_MODERADA = 0.4;

const CORTE_FORTE = 0.6;

const CRITERIO_CLASSIFICACAO =
  "Classificação pelo coeficiente de Spearman (postos, com empates tratados " +
  "por posto médio): módulo abaixo de 0,20 é lido como sem associação clara; " +
  "de 0,20 a 0,40, fraca; de 0,40 a 0,60, moderada; 0,60 ou mais, forte.";

export function classifyAssociation(
  coeficiente: number | null,
): AssociationClassification {
  if (coeficiente === null || !Number.isFinite(coeficiente)) {
    return {
      direction: "sem associação clara",
      strength: "fraca",
      label: "sem associação calculada",
      coeficiente: null,
      criterio: CRITERIO_CLASSIFICACAO,
    };
  }
  const modulo = Math.abs(coeficiente);
  const strength: AssociationStrength =
    modulo >= CORTE_FORTE
      ? "forte"
      : modulo >= CORTE_MODERADA
        ? "moderada"
        : "fraca";
  if (modulo < CORTE_SEM_ASSOCIACAO) {
    return {
      direction: "sem associação clara",
      strength: "fraca",
      label: "sem associação clara",
      coeficiente,
      criterio: CRITERIO_CLASSIFICACAO,
    };
  }
  const direction: AssociationDirection = coeficiente > 0 ? "positiva" : "negativa";
  return {
    direction,
    strength,
    label: `associação ${direction} ${strength}`,
    coeficiente,
    criterio: CRITERIO_CLASSIFICACAO,
  };
}

export function formatAssociationCoefficient(valor: number): string {
  return valor.toFixed(2).replace(".", ",");
}

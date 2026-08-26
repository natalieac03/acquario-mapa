/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.sh a partir do campanha.conf.
 * NÃO EDITE À MÃO: a próxima aplicação sobrescreve. Para mudar qualquer
 * valor, edite o campanha.conf e rode o aplicador de novo.
 */

/**
 * Fonte única da verdade sobre "que estado é este".
 */
export const ESTADO = {
  /** Sigla usada pelo TSE e pelo IBGE nas URLs e nos arquivos de dados. */
  uf: "RS",
  nome: "Rio Grande do Sul",
  /** Código numérico do IBGE. Todo código municipal do estado começa com ele. */
  codigoIbge: "43",
  municipios: 497,
  /** Centro aproximado para o enquadramento inicial do mapa. */
  centro: { lat: -29.7, lng: -53.4 },
  /** Retângulo que contém o estado, com folga; restringe a navegação do mapa. */
  limites: {
    north: -26.9,
    south: -33.9,
    west: -57.8,
    east: -49.5,
  },
  /** Capital: usada como exemplo em textos de interface e sugestões do agente. */
  capital: { nome: "Porto Alegre", codigoIbge: "4314902" },
  /** Primeiro dígito do CEP do estado; valida endereços na tela de cadastros. */
  cepPrefixo: "9",
} as const;

const parametrosMalha = new URLSearchParams({
  formato: "application/vnd.geo+json",
  qualidade: "minima",
  intrarregiao: "municipio",
});

/** Malha municipal oficial, buscada em runtime (não versionamos o GeoJSON). */
export const URL_MALHA_MUNICIPAL =
  `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${ESTADO.uf}?${parametrosMalha.toString()}`;

export const URL_MUNICIPIOS =
  `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${ESTADO.uf}/municipios`;

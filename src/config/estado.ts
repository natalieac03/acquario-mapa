/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.
 * Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
 * python3 scripts/aplicar_campanha.py.
 *
 * Configuração do estado no frontend: sigla, nome, código IBGE, municípios esperados
 * (validação dura no ETL), centro e limites do mapa, capital e faixas de CEP; as URLs
 * do IBGE saem da sigla. scripts/estado.py e backend/app/estado.py saem do mesmo conf,
 * e um teste compara os três.
 */

export const ESTADO = {
  uf: "RS",
  nome: "Rio Grande do Sul",
  de: "do Rio Grande do Sul",
  em: "no Rio Grande do Sul",
  codigoIbge: "43",
  municipios: 497,
  centro: { lat: -29.7, lng: -53.4 },
  limites: {
    north: -26.9,
    south: -33.9,
    west: -57.8,
    east: -49.5,
  },
  capital: { nome: "Porto Alegre", codigoIbge: "4314902" },
  cepFaixas: [
    [90_000_000, 99_999_999],
  ],
} as const;

export function cepPertenceAoEstado(cepDigitos: string): boolean {
  if (!/^\d{8}$/.test(cepDigitos)) return false;
  const numero = Number(cepDigitos);
  return ESTADO.cepFaixas.some(([inicio, fim]) => inicio <= numero && numero <= fim);
}

export function codigoIbgeDoEstado(codigo: string): boolean {
  return /^\d{7}$/.test(codigo) && codigo.startsWith(ESTADO.codigoIbge);
}

const parametrosMalha = new URLSearchParams({
  formato: "application/vnd.geo+json",
  qualidade: "minima",
  intrarregiao: "municipio",
});

export const URL_MALHA_MUNICIPAL =
  `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${ESTADO.uf}?${parametrosMalha.toString()}`;

export const URL_MUNICIPIOS =
  `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${ESTADO.uf}/municipios`;

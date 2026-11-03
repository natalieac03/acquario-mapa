/**
 * As duas ressalvas obrigatórias, na ordem em que o relatório as publica: a de causalidade
 * acompanha TODA associação calculada, sem exceção; a do dado agregado (falácia ecológica)
 * lembra que o dado é do município, não da pessoa.
 */
export const RESSALVA_CAUSALIDADE =
  "Correlação não implica causalidade. Outros fatores territoriais podem " +
  "estar associados simultaneamente ao desempenho eleitoral.";

export const RESSALVA_DADO_AGREGADO =
  "Os dados representam características agregadas dos municípios. Eles " +
  "permitem identificar associações territoriais, mas não revelam o perfil " +
  "individual de quem votou na candidatura.";

export const RESSALVAS_OBRIGATORIAS = [
  RESSALVA_CAUSALIDADE,
  RESSALVA_DADO_AGREGADO,
] as const;


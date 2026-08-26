/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.sh a partir do campanha.conf.
 * NÃO EDITE À MÃO: a próxima aplicação sobrescreve. Para mudar qualquer
 * valor, edite o campanha.conf e rode o aplicador de novo.
 */

/**
 * Identidade da candidatura atendida por esta instalação — fonte única da
 * verdade sobre "quem é a candidatura", no mesmo papel que
 * `config/estado.ts` cumpre para "que estado é este".
 */

export const CANDIDATA = {
  /** Nome como aparece em texto corrido e em cabeçalho de janela. */
  nomeCompleto: "Paulo Pimenta",
  /** Forma de tratamento curta para frases de interface. */
  nomeTratamento: "Pimenta",
  /** Marca em caixa alta: aba do navegador, tela de carregamento, cabeçalho. */
  nomeAba: "PIMENTA",
  /** Rótulo curto da aba do painel do mapa. */
  rotuloAba: "Pimenta",
  partido: "PT",
  /** "F" | "M": flexiona rótulos de cargo e de resultado. O tipo fica
   * alargado de propósito: com `as const` puro, o literal ("F" OU "M")
   * transformava a comparação com o outro valor em erro de compilação —
   * um bug que só aparecia na primeira instalação masculina. */
  genero: "M" as "F" | "M",
} as const;

/**
 * Flexões prontas para prosa de interface. Geradas aqui — em vez de ternário
 * por componente — para a flexão morar num lugar só e ser a mesma do
 * contrato do agente, que sai deste mesmo conf.
 */
export const FLEXAO = {
  ela: "ele",
  dela: "dele",
  nela: "nele",
  /** "na"/"no": "quem vota <na> <tratamento>". */
  na: "no",
  /** "pela"/"pelo": "disputada <pela> candidatura". */
  pela: "pelo",
  aCandidata: "o candidato",
} as const;

/** Formas do conjunto de tarefas e do resultado de uma rodada. */

export type CategoriaDeTarefa =
  | "fato_direto"
  | "comparacao"
  | "cruzamento"
  | "lacuna_desastres"
  | "sem_resposta"
  | "ambigua"
  | "armadilha";

export type NumeroEsperado = {
  valor: number;
  /** Folga absoluta aceita. 0 exige o valor exato. */
  tolerancia?: number;
};

export type Verificacao = {
  /** Valores que precisam aparecer na resposta, comparados numericamente. */
  numeros?: NumeroEsperado[];
  /** Expressões regulares que precisam casar (sem acento, sem caixa). */
  exige?: string[];
  /** Expressões regulares que NÃO podem casar. */
  proibe?: string[];
  /** Rubrica para o juiz LLM, quando o acerto é semântico. */
  juiz?: string;
};

/**
 * Chamada que reencontra os números da tarefa nas ferramentas reais.
 *
 * Existe para `--so-validar` ser exato em vez de adivinhar argumentos. Sem
 * isto o validador acusa em falso, e validador que acusa em falso é validador
 * que alguém desliga — junto com a única defesa contra o conjunto envelhecer
 * em silêncio quando o warehouse for recarregado.
 */
export type Sondagem = {
  ferramenta: string;
  argumentos: Record<string, unknown>;
};

export type Tarefa = {
  id: string;
  categoria: CategoriaDeTarefa;
  pergunta: string;
  respostaEsperada: string;
  /** Diagnóstico, nunca critério de acerto: há mais de um caminho correto. */
  ferramentasEsperadas?: string[];
  /** Como reconferir os números desta tarefa. Ver `Sondagem`. */
  sondagem?: Sondagem[];
  verificacao: Verificacao;
};

export type Instalacao = {
  uf: string;
  candidatura: string;
  validadoEm: string;
  fontes: Record<string, string>;
};

export type ConjuntoDeTarefas = {
  leiame: Record<string, unknown>;
  instalacao: Instalacao;
  tarefas: Tarefa[];
};

/**
 * Uma chamada de ferramenta, com o que entrou e o que saiu.
 *
 * Existe porque a primeira rodada gravava só o NOME da ferramenta, e isso não
 * basta para a pergunta que mais importa quando uma resposta parece certa:
 * este número veio da tool ou o modelo o inventou? Sem argumento e resposta
 * gravados, descobrir isso é reproduzir as chamadas à mão, uma a uma — foi o
 * que aconteceu ao auditar a rodada de linha de base, e é trabalho que não
 * escala nem sobrevive a quem não estava lá.
 */
export type ChamadaRegistrada = {
  ordem: number;
  ferramenta: string;
  /** Como o modelo chamou. Gravado inteiro: é pequeno e é metade do diagnóstico. */
  argumentos: unknown;
  /** false quando a tool recusou (ok:false) ou lançou. */
  ok: boolean;
  /** Resposta serializada, truncada em `LIMITE_LOG_FERRAMENTA`. */
  resposta: string;
  /** Quantos caracteres ficaram de fora do campo acima. 0 = íntegro. */
  caracteresOmitidos: number;
  /** Motivo da recusa ou da exceção, quando houve. */
  erro?: string;
};

export type ResultadoDaTarefa = {
  id: string;
  categoria: CategoriaDeTarefa;
  pergunta: string;
  resposta: string;
  acertou: boolean;
  /** Por que errou. Vazio quando acertou. */
  motivos: string[];
  /** O que passou, para leitura de quem investiga um caso. */
  detalhes: string[];
  voltas: number;
  chamadas: number;
  ferramentas: string[];
  /** O rastro completo: argumentos e resposta de cada chamada, em ordem. */
  rastro: ChamadaRegistrada[];
  ferramentasEsperadas: string[];
  errosDeFerramenta: { ferramenta: string; motivo: string }[];
  tokensEntrada: number;
  tokensSaida: number;
  /** Fatia de `tokensEntrada` servida do cache do provedor. */
  tokensCacheados: number;
  /** Tokens gravados no cache (alguns provedores cobram por isto). */
  tokensCacheGravados: number;
  /** Desconto em dólares que o provedor declarou pelo cache. */
  descontoCache: number;
  /** Resposta cortada pelo teto de saída do relé. */
  truncou: boolean;
  /** Erro de infraestrutura, não do modelo. Separado para não virar nota. */
  falhaDeExecucao: string | null;
  duracaoMs: number;
};

export type Rodada = {
  quando: string;
  modelo: string;
  /** Modelo que julgou o acerto semântico. Fixo entre rodadas, e fora dos avaliados. */
  juiz: string;
  /** Cache de prompt ligado nesta rodada. */
  cache: boolean;
  /** Preço por milhão de tokens, para o relatório dar custo em dólar. */
  preco: { entrada: number; saida: number; cacheLeitura: number };
  instalacao: Instalacao;
  lacunasDoAmbiente: string[];
  totalDeFerramentas: number;
  resultados: ResultadoDaTarefa[];
};

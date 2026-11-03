/**
 * Sugestões prontas do agente: só o estado configurado e só o que o contrato
 * (shared/agent-tools.json) responde, incluindo comparação de até 3 municípios.
 */
import { ESTADO } from "../../config/estado.ts";
import { CANDIDATA, FLEXAO } from "../../config/campanha.ts";

export const SUGESTOES = [
  `Quais os três bairros que mais votam ${FLEXAO.na} ${CANDIDATA.nomeTratamento} em ${ESTADO.capital.nome}?`,
  `Em ${ESTADO.capital.nome}, quais bairros votaram mais à esquerda no último pleito?`,
  `Qual o retrato de ${ESTADO.capital.nome}?`,
  `Quais os maiores municípios ${ESTADO.de} em eleitorado?`,
  `Onde o índice ideológico é mais à esquerda ${ESTADO.em}?`,
];

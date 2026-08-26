/**
 * A UF que esta instalação cobre — DERIVADA de `config/estado.ts`.
 *
 * Este arquivo já foi uma segunda configuração de estado, com "go", "GO",
 * "goias" e "Goiás" escritos como literais: duas fontes de verdade que
 * precisavam concordar na mão. Sinal claro da origem: o código de erro do
 * serviço de CEP dizia "outside" seguido da sigla de OUTRO estado — sobra de
 * outra instalação que ninguém via porque nada quebrava.
 *
 * Os exports continuam (os consumidores não mudaram); o que acabou foi o
 * literal. Editar estado é editar `config/estado.ts`, um lugar só.
 */

import { ESTADO } from "../config/estado.ts";

/** Sigla em minúsculas, para caminhos e comparações insensíveis. */
export const STATE_UF = ESTADO.uf.toLowerCase();

/** Sigla em maiúsculas, como o TSE grava em SG_UF. */
export const STATE_UF_UPPER = ESTADO.uf;

/** Nome sem acento e minúsculo, para comparação de texto livre. */
export const STATE_NAME_NORMALIZED = ESTADO.nome
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase();

/** Nome do estado para a interface. */
export const STATE_LABEL = ESTADO.nome;

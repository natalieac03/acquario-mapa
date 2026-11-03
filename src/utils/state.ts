/**
 * A UF que esta instalação cobre, DERIVADA de `config/estado.ts`: nenhum literal de
 * estado aqui. Editar estado é editar `config/estado.ts`, um lugar só.
 * - STATE_UF: sigla minúscula, para caminhos e comparações insensíveis;
 *   STATE_UF_UPPER: maiúscula, como o TSE grava em SG_UF.
 * - STATE_NAME_NORMALIZED: nome sem acento e minúsculo, para texto livre;
 *   STATE_LABEL: nome para a interface.
 */
import { ESTADO } from "../config/estado.ts";

export const STATE_UF = ESTADO.uf.toLowerCase();

export const STATE_UF_UPPER = ESTADO.uf;

export const STATE_NAME_NORMALIZED = ESTADO.nome
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase();

export const STATE_LABEL = ESTADO.nome;

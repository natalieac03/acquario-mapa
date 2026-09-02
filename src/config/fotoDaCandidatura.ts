/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.sh a partir do campanha.conf.
 * NÃO EDITE À MÃO: a próxima aplicação sobrescreve. Para mudar qualquer
 * valor, edite o campanha.conf e rode o aplicador de novo.
 */

/**
 * Retrato da candidatura desta instalação, copiado para src/assets/ pelo
 * aplicador a partir de `CANDIDATA_FOTO` no campanha.conf.
 *
 * O caminho é sempre interno ao repositório: o build roda em container que
 * não enxerga o disco de quem aplicou.
 */

import foto from "../assets/candidata-foto.jpeg";

export const FOTO_DA_CANDIDATURA: string | null = foto;

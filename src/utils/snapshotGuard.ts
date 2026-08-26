/**
 * Guarda de procedência dos snapshots: o dado em `src/data/` é DESTE estado?
 *
 * O buraco que isto fecha. `buildTerritorialDataset` já compara os snapshots
 * ENTRE SI — se o eleitorado e o socioeconômico discordarem do recorte, ele
 * levanta erro. O que ninguém comparava era o snapshot contra a instalação:
 * dois arquivos do estado anterior concordam perfeitamente um com o outro.
 *
 * O cenário real (já aconteceu uma vez, com -46.189 linhas de diff): extrair
 * um zip da campanha anterior por cima do repositório desta. Os arquivos vêm
 * com `status: "ok"`, então o `gerar_dados.sh` os considera prontos e não
 * regenera; os tipos batem, então o TypeScript compila; a marca no topo da
 * tela vem do `candidata.ts`, então continua dizendo o nome certo. O painel
 * abre inteiro, bonito, mostrando os municípios do estado errado.
 *
 * A guarda é barata e roda uma vez, na montagem do dataset. Snapshot ainda
 * placeholder (`status: "pendente"`) passa livre: ele não afirma dado nenhum.
 */

import { ESTADO } from "../config/estado.ts";

type MetadataComProcedencia = {
  state?: string;
  status?: string;
};

/**
 * Levanta erro se o snapshot afirmar ser de outro estado.
 *
 * @param rotulo Nome do arquivo, para a mensagem dizer QUAL snapshot está
 *   errado — "um dos snapshots" obrigaria a abrir os cinco na mão.
 */
export function conferirProcedencia(
  rotulo: string,
  metadata: MetadataComProcedencia | null | undefined,
): void {
  if (!metadata) return;
  if (metadata.status === "pendente") return;

  const declarado = metadata.state;
  if (typeof declarado !== "string" || declarado.length === 0) return;

  if (declarado.toUpperCase() !== ESTADO.uf.toUpperCase()) {
    throw new Error(
      `O snapshot ${rotulo} é de ${declarado}, mas esta instalação é de ` +
        `${ESTADO.nome} (${ESTADO.uf}). Provável causa: dado de outra campanha ` +
        `extraído por cima deste repositório. Apague src/data/ e backend/data/ ` +
        `e rode \`bash gerar_dados.sh\`.`,
    );
  }
}

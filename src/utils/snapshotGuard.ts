/**
 * Guarda de procedência dos snapshots: o dado em `src/data/` é DESTE estado?
 * `buildTerritorialDataset` só compara os snapshots ENTRE SI; dois arquivos do estado
 * anterior concordam perfeitamente um com o outro, então a comparação contra a
 * instalação mora aqui. Nem `gerar_dados.sh` (status "ok"), nem o TypeScript, nem a
 * marca da tela (vem do `candidata.ts`) acusam o dado de outro estado.
 * - Barata, roda uma vez, na montagem do dataset; sigla comparada sem caixa.
 * - Snapshot placeholder (`status: "pendente"`) ou sem estado declarado passa livre:
 *   não afirma dado nenhum.
 * - O erro leva o nome do arquivo (`rotulo`): "um dos snapshots" obrigaria a abrir
 *   todos na mão.
 */
import { ESTADO } from "../config/estado.ts";

type MetadataComProcedencia = {
  state?: string;
  status?: string;
};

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

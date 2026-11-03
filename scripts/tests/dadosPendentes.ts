/**
 * Detector de snapshot ainda não gerado, usado no `skip` dos testes de domínio.
 *
 * A instalação nasce SEM dados: os arquivos de src/data são placeholders até alguém
 * rodar gerar_dados.sh (TSE e IBGE). Sem isso, um teste que afirma a contagem real
 * de municípios falharia por falta de dado, não por defeito, e dezenas de falhas
 * vermelhas esconderiam a única que importa. Por isso esses testes se ANUNCIAM como
 * pulados, com a instrução do que rodar, e voltam a valer sozinhos quando os dados
 * existem, sem editar teste nenhum.
 * - estaPendente: placeholder é arquivo ausente, status "pendente" ou zero municípios.
 * - BASE_PENDENTE cobre os snapshots que quase todo teste de domínio precisa
 *   (eleitorado e socioeconômico); ELEICOES_PENDENTES, o histórico eleitoral.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const INSTRUCAO_GERAR =
  "dados de Goiás ainda não gerados — rode `bash gerar_dados.sh` na raiz do projeto";

function lerJson(caminhoRelativo: string): Record<string, unknown> | null {
  try {
    const url = new URL(`../../${caminhoRelativo}`, import.meta.url);
    return JSON.parse(readFileSync(fileURLToPath(url), "utf-8"));
  } catch {
    return null;
  }
}

export function estaPendente(caminhoRelativo: string): boolean {
  const conteudo = lerJson(caminhoRelativo);
  if (!conteudo) return true;
  const metadata = (conteudo.metadata ?? {}) as Record<string, unknown>;
  if (metadata.status === "pendente") return true;
  const total = metadata.municipalityCount;
  return typeof total === "number" && total === 0;
}

export const BASE_PENDENTE =
  estaPendente("src/data/electorate.json") ||
  estaPendente("src/data/socioeconomic.json");

export const ELEICOES_PENDENTES = estaPendente("src/data/election-history.json");

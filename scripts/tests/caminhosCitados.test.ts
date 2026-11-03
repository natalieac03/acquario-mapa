/**
 * Todo caminho de arquivo citado no contrato do agente e em docs/decisoes.md existe.
 *
 * - Contrato: as duas cópias geradas (shared/ e backend/data/) e os dois templates;
 *   nas strings do JSON vale o que começa numa pasta do repositório ou termina em
 *   extensão de código. decisoes.md: todo trecho entre crases com cara de caminho (tem
 *   "/" ou extensão conhecida); em "arquivo › teste" vale o arquivo.
 * - Vale caminho a partir da raiz ou relativo a uma subpasta: `config/estado.ts` casa
 *   com src/config/estado.ts, `tse_io.py` com scripts/tse_io.py. Pasta citada com "/"
 *   no fim tem de existir como pasta.
 * - Nome que não existe de propósito (o nome errado que um bug descreve) é exceção com
 *   motivo em CITADOS_SEM_ARQUIVO; motivo vazio reprova.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { casa, semMotivo, type Excecao } from "./excecoes.ts";

function raiz(relativo = ""): string {
  return fileURLToPath(new URL(`../../${relativo}`, import.meta.url));
}

const CONTRATOS = [
  "shared/agent-tools.json",
  "backend/data/agent-tools.json",
  "shared/agent-tools.template.json",
  "backend/data/agent-tools.template.json",
];

const CITADOS_SEM_ARQUIVO: readonly Excecao[] = [
  {
    arquivo: "places.json",
    motivo: "Nome errado com que o ETL gravava a camada de locais; a entrada descreve esse bug.",
  },
];

const PASTAS_FORA: readonly Excecao[] = [
  { arquivo: "**/node_modules", motivo: "Dependências de terceiros." },
  { arquivo: "**/.git", motivo: "Objetos do git." },
  { arquivo: "**/.venv", motivo: "Ambiente virtual do Python." },
  { arquivo: "**/__pycache__", motivo: "Bytecode gerado pelo Python." },
  { arquivo: "**/.backups", motivo: "Cópias locais fora do git." },
  { arquivo: "**/dist", motivo: "Build gerado." },
];

function arquivosDoRepositorio(): { arquivos: string[]; pastas: string[] } {
  const arquivos: string[] = [];
  const pastas: string[] = [];
  const visitar = (dir: string) => {
    for (const nome of readdirSync(raiz(dir))) {
      const relativo = dir ? `${dir}/${nome}` : nome;
      if (casa(PASTAS_FORA, `x/${relativo}`)) continue;
      if (statSync(raiz(relativo)).isDirectory()) {
        pastas.push(relativo);
        visitar(relativo);
      } else arquivos.push(relativo);
    }
  };
  visitar("");
  return { arquivos, pastas };
}

const ARVORE = arquivosDoRepositorio();

function existe(citado: string): boolean {
  const ehPasta = citado.endsWith("/");
  const caminho = citado.replace(/\/$/, "");
  const lista = ehPasta ? ARVORE.pastas : [...ARVORE.arquivos, ...ARVORE.pastas];
  return lista.some((item) => item === caminho || item.endsWith(`/${caminho}`));
}

function pareceCaminho(trecho: string): boolean {
  return (
    /^[\w.\-/]+$/.test(trecho) &&
    (trecho.includes("/") || /\.(ts|tsx|py|sh|json|md|css|mjs|conf)$/.test(trecho))
  );
}

function stringsDoJson(valor: unknown): string[] {
  if (typeof valor === "string") return [valor];
  if (Array.isArray(valor)) return valor.flatMap(stringsDoJson);
  if (valor && typeof valor === "object") return Object.values(valor).flatMap(stringsDoJson);
  return [];
}

function citadosNoContrato(arquivo: string): string[] {
  const texto = stringsDoJson(JSON.parse(readFileSync(raiz(arquivo), "utf8"))).join("\n");
  const caminho = /(?<![\w.\-/])(?:(?:src|scripts|backend|shared|docs)\/[\w.\-/]*|[\w-]+(?:\/[\w.-]+)*\.(?:ts|tsx|py|sh|md))/g;
  return [...texto.matchAll(caminho)].map((casada) => casada[0]).filter(pareceCaminho);
}

function citadosNasDecisoes(): string[] {
  const texto = readFileSync(raiz("docs/decisoes.md"), "utf8");
  return [...texto.matchAll(/`([^`]+)`/g)]
    .map((casada) => casada[1].split(" › ")[0].trim())
    .filter(pareceCaminho);
}

test("toda exceção dos caminhos citados tem motivo", () => {
  assert.deepEqual(semMotivo({ CITADOS_SEM_ARQUIVO, PASTAS_FORA }), []);
});

test("todo caminho citado no contrato do agente existe", () => {
  for (const contrato of CONTRATOS) {
    const citados = citadosNoContrato(contrato);
    assert.ok(citados.length > 0, `${contrato} não cita caminho nenhum: a varredura quebrou?`);
    const faltam = citados.filter((citado) => !casa(CITADOS_SEM_ARQUIVO, citado) && !existe(citado));
    assert.deepEqual(faltam, [], `${contrato} cita caminhos que não existem`);
  }
});

test("todo caminho citado em docs/decisoes.md existe", () => {
  const citados = citadosNasDecisoes();
  assert.ok(citados.length > 50, "decisoes.md quase não cita caminhos: a varredura quebrou?");
  const faltam = citados.filter((citado) => !casa(CITADOS_SEM_ARQUIVO, citado) && !existe(citado));
  assert.deepEqual([...new Set(faltam)], []);
});

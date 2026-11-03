/**
 * Coerência entre os snapshots publicados: cópias comuns entre src/data, shared e
 * backend/data idênticas, manifesto com o SHA-256 real de cada cópia, nenhum
 * espelho pendente em src/data com dado no backend, e camada de locais só no nome
 * que o mapa carrega e gerada sobre o electorate.json atual.
 *
 * Essas falhas são silenciosas: nenhuma quebra build, tipo ou lint, por isso só um
 * teste as pega. O hash do eleitorado aparece em dois campos dos metadados dos
 * locais e os dois não podem divergir.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { ESTADO } from "../../src/config/estado.ts";

const raiz = (relativo: string) => new URL(`../../${relativo}`, import.meta.url);

function sha256(relativo: string): string {
  return createHash("sha256").update(readFileSync(raiz(relativo))).digest("hex");
}

function json<T>(relativo: string): T {
  return JSON.parse(readFileSync(raiz(relativo), "utf8")) as T;
}

test("todo arquivo comum entre src/data e backend/data é idêntico", () => {
  const backend = new Set(readdirSync(raiz("backend/data")));
  const comuns = readdirSync(raiz("src/data")).filter(
    (nome) => nome.endsWith(".json") && backend.has(nome),
  );
  assert.ok(comuns.length >= 5, `esperava os snapshots espelhados, achei ${comuns.join(", ")}`);
  for (const nome of comuns) {
    assert.equal(
      sha256(`backend/data/${nome}`),
      sha256(`src/data/${nome}`),
      `${nome}: backend/data difere de src/data — rode python3 scripts/sincronizar_snapshots.py`,
    );
  }
});

test("todo arquivo comum entre shared e backend/data é idêntico", () => {
  const backend = new Set(readdirSync(raiz("backend/data")));
  for (const nome of readdirSync(raiz("shared")).filter((item) => backend.has(item))) {
    assert.equal(
      sha256(`backend/data/${nome}`),
      sha256(`shared/${nome}`),
      `${nome}: backend/data difere de shared — rode python3 scripts/sincronizar_snapshots.py`,
    );
  }
});

test("o manifesto de backend/data registra o SHA-256 real de cada cópia", () => {
  const manifesto = json<{ arquivos: Record<string, { origem: string; sha256: string }> }>(
    "backend/data/manifest.json",
  );
  const nomes = Object.keys(manifesto.arquivos);
  assert.ok(nomes.length > 0);
  for (const [nome, entrada] of Object.entries(manifesto.arquivos)) {
    assert.equal(sha256(`backend/data/${nome}`), entrada.sha256, `${nome}: manifesto desatualizado`);
    assert.equal(sha256(entrada.origem), entrada.sha256, `${nome}: origem mudou depois da cópia`);
  }
});

test("nenhum snapshot espelhado está pendente em src/data com dado no backend", () => {
  const backend = new Set(readdirSync(raiz("backend/data")));
  for (const nome of readdirSync(raiz("src/data")).filter((item) => backend.has(item))) {
    const status = json<{ metadata?: { status?: string } }>(`src/data/${nome}`).metadata?.status;
    assert.notEqual(status, "pendente", `${nome} está pendente em src/data`);
  }
});

const LOCAIS = `src/data/polling/places-${ESTADO.uf.toLowerCase()}.json`;

test("a camada de locais existe no nome que o mapa carrega, e só nele", () => {
  assert.ok(existsSync(raiz(LOCAIS)), `${LOCAIS} não existe`);
  assert.equal(
    existsSync(raiz("src/data/polling/places.json")),
    false,
    "places.json não é lido por ninguém: um arquivo ao lado do real só confunde",
  );
});

test("a camada de locais foi gerada sobre o electorate.json atual", () => {
  const metadados = json<{
    metadata: {
      electorateSha256?: string;
      inputFiles?: { electorate?: { sha256?: string } };
    };
  }>(LOCAIS).metadata;
  const atual = sha256("src/data/electorate.json");
  assert.equal(
    metadados.electorateSha256,
    atual,
    `${LOCAIS} foi gerado sobre outro electorate.json: rode FORCAR=1 bash gerar_dados.sh ` +
      "(ou scripts/process_tse_sections.py) para regerar os locais",
  );
  assert.equal(metadados.inputFiles?.electorate?.sha256, atual);
});

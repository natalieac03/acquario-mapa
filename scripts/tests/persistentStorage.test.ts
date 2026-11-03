/**
 * Armazenamento local por estado e usuário (utils/persistentStorage.ts).
 *
 * - O prefixo separa estado e usuário; o logout apaga só as chaves daquele usuário, e
 *   chaves antigas sem dono são removidas.
 * - Ler e gravar toleram ausência, JSON quebrado e armazenamento negado.
 * - Hooks nunca tocam o localStorage direto: tudo passa por este módulo, e o
 *   AuthProvider limpa o prefixo no logout.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  CHAVES_LEGADAS,
  gravarArmazenado,
  lerArmazenado,
  limparChavesLegadas,
  limparPrefixo,
  prefixoDeArmazenamento,
  type ArmazenamentoSimples,
} from "../../src/utils/persistentStorage.ts";

class ArmazenamentoFalso implements ArmazenamentoSimples {
  dados = new Map<string, string>();
  falhar = false;
  get length() {
    return this.dados.size;
  }
  key(indice: number) {
    return [...this.dados.keys()][indice] ?? null;
  }
  getItem(chave: string) {
    if (this.falhar) throw new Error("negado");
    return this.dados.get(chave) ?? null;
  }
  setItem(chave: string, valor: string) {
    if (this.falhar) throw new Error("cota");
    this.dados.set(chave, valor);
  }
  removeItem(chave: string) {
    this.dados.delete(chave);
  }
}

test("o prefixo separa estado e usuário", () => {
  assert.equal(prefixoDeArmazenamento("GO", "u-1"), "acqr:go:u-1");
  assert.equal(prefixoDeArmazenamento("GO", null), "acqr:go:anonimo");
  assert.notEqual(prefixoDeArmazenamento("GO", "u-1"), prefixoDeArmazenamento("GO", "u-2"));
  assert.notEqual(prefixoDeArmazenamento("GO", "u-1"), prefixoDeArmazenamento("RS", "u-1"));
});

test("ler e gravar toleram ausência, JSON quebrado e armazenamento negado", () => {
  const armazenamento = new ArmazenamentoFalso();
  assert.equal(lerArmazenado(armazenamento, "x"), null);
  gravarArmazenado(armazenamento, "x", { a: 1 });
  assert.deepEqual(lerArmazenado(armazenamento, "x"), { a: 1 });
  armazenamento.dados.set("quebrado", "{nao é json");
  assert.equal(lerArmazenado(armazenamento, "quebrado"), null);
  armazenamento.falhar = true;
  assert.equal(lerArmazenado(armazenamento, "x"), null);
  assert.doesNotThrow(() => gravarArmazenado(armazenamento, "y", 1));
  assert.equal(lerArmazenado(null, "x"), null);
  assert.doesNotThrow(() => gravarArmazenado(null, "x", 1));
});

test("logout apaga só as chaves daquele usuário", () => {
  const armazenamento = new ArmazenamentoFalso();
  const meu = prefixoDeArmazenamento("GO", "u-1");
  const outro = prefixoDeArmazenamento("GO", "u-2");
  gravarArmazenado(armazenamento, `${meu}:municipality-favorites:v1`, ["5208707"]);
  gravarArmazenado(armazenamento, `${meu}:polling:v1`, {});
  gravarArmazenado(armazenamento, `${outro}:polling:v1`, {});
  gravarArmazenado(armazenamento, "outro-app", 1);
  limparPrefixo(armazenamento, meu);
  assert.deepEqual([...armazenamento.dados.keys()].sort(), [`${outro}:polling:v1`, "outro-app"].sort());
});

test("chaves antigas, sem dono, são removidas", () => {
  const armazenamento = new ArmazenamentoFalso();
  for (const chave of CHAVES_LEGADAS) armazenamento.setItem(chave, "[]");
  armazenamento.setItem("outro-app", "1");
  limparChavesLegadas(armazenamento);
  assert.deepEqual([...armazenamento.dados.keys()], ["outro-app"]);
});

test("hooks não tocam o localStorage direto; o logout limpa o prefixo", () => {
  const pasta = new URL("../../src/hooks/", import.meta.url);
  for (const nome of readdirSync(pasta)) {
    const texto = readFileSync(new URL(nome, pasta), "utf8");
    assert.doesNotMatch(texto, /localStorage/, `${nome} acessa o localStorage direto`);
  }
  const provider = readFileSync(new URL("../../src/auth/AuthProvider.tsx", import.meta.url), "utf8");
  assert.match(provider, /limparPrefixo\(navegador\(\), storagePrefix\)/);
  assert.match(provider, /prefixoDeArmazenamento\(ESTADO\.uf, user\?\.id \?\? null\)/);
});

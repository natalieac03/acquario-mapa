/**
 * Invariantes da navegação em dois grupos (utils/painelGrupos.ts). A que importa é a
 * primeira: aba que não está em grupo nenhum some da interface sem erro de compilação,
 * sem aviso de lint e sem teste vermelho. As abas declaradas são lidas do fonte de
 * SidebarTab, não de uma cópia à mão, para a aba nova ser acusada no dia em que nascer.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ABAS_FORA_DOS_GRUPOS,
  ABAS_POR_GRUPO,
  GRUPOS,
  GRUPO_PADRAO,
  ehGrupo,
  grupoDaAba,
  sanitizarGrupo,
} from "../../src/utils/painelGrupos.ts";
import type { SidebarTab } from "../../src/types/workspace.ts";


function raiz(relativo: string): string {
  return fileURLToPath(new URL(`../../${relativo}`, import.meta.url));
}

function abasDeclaradas(): SidebarTab[] {
  const fonte = readFileSync(raiz("src/types/workspace.ts"), "utf-8");
  const bloco = fonte.match(/export type SidebarTab =([\s\S]*?);/);
  assert.ok(bloco, "não achei a união SidebarTab em types/workspace.ts");
  return [...bloco[1].matchAll(/\|\s*"([a-zA-Z]+)"/g)].map(
    (casada) => casada[1] as SidebarTab,
  );
}

test("toda aba declarada pertence a um grupo ou está explicitamente fora", () => {
  const declaradas = abasDeclaradas();
  assert.ok(declaradas.length >= 10, "a leitura da união trouxe pouca coisa");

  for (const aba of declaradas) {
    const grupo = grupoDaAba(aba);
    const fora = ABAS_FORA_DOS_GRUPOS.includes(aba);
    assert.ok(
      grupo !== null || fora,
      `a aba "${aba}" não está em grupo nenhum nem foi declarada fora deles — ` +
        "ela não tem botão e ninguém chega nela.",
    );
    assert.ok(
      !(grupo !== null && fora),
      `a aba "${aba}" está num grupo E na lista de fora dos grupos.`,
    );
  }
});

test("nenhuma aba aparece em dois grupos", () => {
  const vistas = new Set<string>();
  for (const grupo of GRUPOS) {
    for (const aba of ABAS_POR_GRUPO[grupo]) {
      assert.ok(!vistas.has(aba), `a aba "${aba}" aparece em mais de um grupo`);
      vistas.add(aba);
    }
  }
});

test("nenhum grupo passa de duas fileiras da grade de quatro", () => {
  for (const grupo of GRUPOS) {
    assert.ok(
      ABAS_POR_GRUPO[grupo].length <= 8,
      `o grupo "${grupo}" tem ${ABAS_POR_GRUPO[grupo].length} abas — passa de duas fileiras de quatro`,
    );
  }
});

test("o Resumo fica fora dos grupos, e o Histórico também", () => {
  assert.deepEqual([...ABAS_FORA_DOS_GRUPOS], ["overview", "history"]);
  assert.equal(grupoDaAba("overview"), null);
  assert.equal(grupoDaAba("history"), null);
});

test("as abas de dados não conhecem a campanha, e as da campanha não são dado público", () => {
  assert.deepEqual(
    [...ABAS_POR_GRUPO.dados],
    ["analysis", "elections", "emendas", "desastres", "spectrum", "polling"],
  );
  assert.deepEqual(
    [...ABAS_POR_GRUPO.campanha],
    [
      "candidate",
      "registrations",
      "social",
      "ads",
      "selection",
      "compare",
    ],
  );
});

test("grupo persistido inválido vira o padrão em vez de deixar o painel sem grade", () => {
  for (const lixo of [null, undefined, "", "outro", 7, {}, ["dados"], "DADOS"]) {
    assert.equal(sanitizarGrupo(lixo), GRUPO_PADRAO);
  }
  assert.equal(sanitizarGrupo("campanha"), "campanha");
  assert.equal(sanitizarGrupo("dados"), "dados");
});

test("ehGrupo aceita só os dois grupos", () => {
  assert.ok(ehGrupo("dados"));
  assert.ok(ehGrupo("campanha"));
  assert.ok(!ehGrupo("Dados"));
  assert.ok(!ehGrupo(null));
});

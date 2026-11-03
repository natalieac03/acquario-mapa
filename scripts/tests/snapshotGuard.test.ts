/**
 * Guarda de procedência dos snapshots (conferirProcedencia): só passa o estado
 * desta instalação, sem distinguir caixa; outro estado é recusado com o nome do
 * arquivo na mensagem; placeholder pendente e metadata sem estado passam.
 *
 * - OUTRO_ESTADO é derivado, nunca escrito à mão: fixar uma sigla criaria o
 *   resíduo que a guarda caça, e no dia em que a instalação fosse aquele estado o
 *   teste ficaria verde por engano.
 * - Os testes montam metadados na mão e não são pulados quando src/data ainda é
 *   placeholder: a guarda precisa valer desde o primeiro dia da instalação.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { ESTADO } from "../../src/config/estado.ts";
import { conferirProcedencia } from "../../src/utils/snapshotGuard.ts";

const OUTRO_ESTADO = ESTADO.uf.toUpperCase() === "RO" ? "AC" : "RO";

test("snapshot do estado desta instalação passa", () => {
  assert.doesNotThrow(() =>
    conferirProcedencia("teste.json", { state: ESTADO.uf, status: "ok" }),
  );
});

test("sigla em caixa diferente ainda é o mesmo estado", () => {
  assert.doesNotThrow(() =>
    conferirProcedencia("teste.json", { state: ESTADO.uf.toLowerCase() }),
  );
});

test("snapshot de outro estado é recusado, com o nome do arquivo na mensagem", () => {
  assert.throws(
    () => conferirProcedencia("src/data/electorate.json", { state: OUTRO_ESTADO }),
    (erro: Error) => {
      assert.match(erro.message, /src\/data\/electorate\.json/);
      assert.match(erro.message, new RegExp(OUTRO_ESTADO));
      assert.match(erro.message, new RegExp(ESTADO.uf));
      return true;
    },
    "trocar o estado de um snapshot precisa falhar alto, não abrir o painel com dado errado",
  );
});

test("placeholder pendente passa: ele não afirma dado nenhum", () => {
  assert.doesNotThrow(() =>
    conferirProcedencia("teste.json", { state: OUTRO_ESTADO, status: "pendente" }),
  );
});

test("metadata sem estado declarado passa em vez de estourar", () => {
  assert.doesNotThrow(() => conferirProcedencia("teste.json", {}));
  assert.doesNotThrow(() => conferirProcedencia("teste.json", null));
  assert.doesNotThrow(() => conferirProcedencia("teste.json", { state: "" }));
});

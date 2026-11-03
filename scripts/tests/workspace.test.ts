/**
 * Área de trabalho (workspace): IDs persistidos limpos e limitados, histórico
 * validado antes de exibir, visita recente no topo sem duplicar, favoritos e
 * comparação limitada a três municípios.
 *
 * A posição relativa é "entre os X% maiores" arredondando para cima: o 1º é top
 * 1%, o último é top 100% e o corte de um quinto cai exatamente em 20%.
 */
import assert from "node:assert/strict";
import test from "node:test";
import type { MunicipalityHistoryEntry } from "../../src/types/workspace.ts";
import { ESTADO } from "../../src/config/estado.ts";
import { BASE_PENDENTE, INSTRUCAO_GERAR } from "./dadosPendentes.ts";
import {
  addComparisonId,
  addHistoryEntry,
  getSelectionSourceLabel,
  getTopElectoratePercent,
  removeMunicipalityId,
  sanitizeHistoryEntries,
  sanitizeMunicipalityIds,
  toggleMunicipalityId,
} from "../../src/utils/workspace.ts";

const validIds = new Set(["1", "2", "3", "4"]);

test("limpa IDs inválidos, duplicados e respeita o limite", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.deepEqual(
    sanitizeMunicipalityIds(["1", "1", "x", 2, "2", "3"], validIds, 2),
    ["1", "2"],
  );
});

test("valida histórico persistido antes de exibi-lo", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.deepEqual(
    sanitizeHistoryEntries(
      [
        { id: "1", source: "map", visitedAt: 100 },
        { id: "1", source: "cep", visitedAt: 90 },
        { id: "x", source: "map", visitedAt: 80 },
        { id: "2", source: "invalid", visitedAt: 70 },
        { id: "3", source: "place", visitedAt: 60 },
      ],
      validIds,
    ),
    [
      { id: "1", source: "map", visitedAt: 100 },
      { id: "3", source: "place", visitedAt: 60 },
    ],
  );
});

test("nova visita move o município para o início sem duplicar", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const history: MunicipalityHistoryEntry[] = [
    { id: "1", source: "map", visitedAt: 100 },
    { id: "2", source: "cep", visitedAt: 90 },
  ];
  const next = addHistoryEntry(history, {
    id: "2",
    source: "workspace",
    visitedAt: 200,
    sequence: 3,
  });

  assert.deepEqual(next, [
    { id: "2", source: "workspace", visitedAt: 200 },
    { id: "1", source: "map", visitedAt: 100 },
  ]);
});

test("favoritos alternam e comparação para em três municípios", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.deepEqual(toggleMunicipalityId(["1"], "1"), []);
  assert.deepEqual(toggleMunicipalityId(["1"], "2"), ["2", "1"]);
  assert.deepEqual(addComparisonId(["1", "2"], "3"), ["1", "2", "3"]);
  assert.deepEqual(addComparisonId(["1", "2", "3"], "4"), ["1", "2", "3"]);
  assert.deepEqual(removeMunicipalityId(["1", "2"], "1"), ["2"]);
});

test("gera leitura de posição relativa e rótulos de origem", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const total = ESTADO.municipios;
  assert.equal(getTopElectoratePercent(1, total), 1);
  assert.equal(getTopElectoratePercent(total, total), 100);
  assert.equal(getTopElectoratePercent(Math.floor(total / 5), total), 20);
  assert.equal(getTopElectoratePercent(Math.floor(total / 5) + 1, total), 21);
  assert.equal(getTopElectoratePercent(1, 0), 100);
  assert.equal(getSelectionSourceLabel("cep"), "Busca por CEP");
  assert.equal(getSelectionSourceLabel("analysis"), "Análise territorial");
  assert.equal(getSelectionSourceLabel("election"), "Histórico eleitoral");
  assert.equal(getSelectionSourceLabel("selection"), "Recorte territorial");
  assert.equal(getSelectionSourceLabel("workspace"), "Painel lateral");
});

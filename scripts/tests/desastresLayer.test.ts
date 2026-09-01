import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ESTADO } from "../../src/config/estado.ts";
import { DESASTRES_METRICS, buildDesastresLayerModel } from "../../src/utils/desastresLayer.ts";
import { MISSING_DATA_COLOR } from "../../src/utils/electorate.ts";
import type { MapLayerId, SidebarTab } from "../../src/types/workspace.ts";

const row = (codigo: string, valor: number | string | null) => ({
  municipio_ibge_codigo: codigo, municipio_nome: `Município ${codigo}`,
  quantidade_registros: Number(valor ?? 0), valor,
});

test("camada cruza 495 respostas com 497 territórios sem fabricar zero", () => {
  assert.equal(ESTADO.municipios, 497);
  const rows = Array.from({ length: 495 }, (_, index) => row(String(4300000 + index), index === 0 ? 0 : index));
  const model = buildDesastresLayerModel(rows);
  assert.equal(model.items.size, 495);
  assert.equal(model.valueFor("4300000"), 0);
  assert.equal(model.valueFor("4399998"), null);
  assert.equal(model.missingColor, MISSING_DATA_COLOR);
  assert.equal(model.bandCounts[0] + model.bandCounts[1] + model.bandCounts[2] + model.bandCounts[3] + model.bandCounts[4], 495);
  assert.equal(typeof model.items.keys().next().value, "string");
});

test("ausentes não entram nos quintis e strings monetárias são preservadas", () => {
  const model = buildDesastresLayerModel([row("4314902", "10.25"), row("4305108", null), row("4300001", "20.50")]);
  assert.deepEqual(model.thresholds, [10.25, 10.25, 20.5, 20.5]);
  assert.equal(model.items.get("4314902")?.valor, "10.25");
  assert.equal(model.items.has("4305108"), false);
});

test("contratos compartilhados e todas as métricas aceitam desastres", () => {
  const layer: MapLayerId = "desastres"; const tab: SidebarTab = "desastres";
  assert.equal(layer, tab);
  assert.deepEqual(DESASTRES_METRICS.map((item) => item.id), ["quantidade_registros", "quantidade_protocolos_distintos", "quantidade_reconhecida", "afetados", "total_deslocados", "mortos", "danos_materiais", "prejuizo_total_fonte"]);
});

test("controller cancela buscas obsoletas e o mapa mantém Emendas isolada", () => {
  const hook = readFileSync(new URL("../../src/hooks/useDesastres.ts", import.meta.url), "utf8");
  const layer = readFileSync(new URL("../../src/components/MunicipalityLayer.tsx", import.meta.url), "utf8");
  assert.match(hook, /new AbortController\(\)/);
  assert.match(hook, /controller\.abort\(\)/);
  assert.match(layer, /activeLayer === "desastres"/);
  assert.match(layer, /activeLayer === "emendas"/);
  assert.match(layer, /desastresController=\{desastresLayer\}/);
});

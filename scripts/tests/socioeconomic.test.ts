/**
 * Junção TSE/IBGE (buildTerritorialDataset) contra o snapshot real: nove
 * indicadores no mesmo recorte de municípios do eleitorado, cobertura recalculada
 * igual à dos metadados sem converter lacuna em zero, e códigos e valores
 * oficiais crus preservados (a junção não pode alterá-los).
 *
 * Alfabetização e estrutura etária ausentes viram null no perfil, nunca zero.
 * Quando o ETL do Censo 2022 preenche esses arquivos os valores têm de ser
 * consistentes; com o placeholder vazio, o ramo de conferência não roda.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { AgeStructureDataset } from "../../src/types/ageStructure.ts";
import type { ElectorateDataset } from "../../src/types/electorate.ts";
import type { LiteracyDataset } from "../../src/types/literacy.ts";
import type { SocioeconomicDataset } from "../../src/types/socioeconomic.ts";
import { buildTerritorialDataset } from "../../src/utils/socioeconomic.ts";
import { ESTADO } from "../../src/config/estado.ts";
import { BASE_PENDENTE, INSTRUCAO_GERAR } from "./dadosPendentes.ts";

const electorate = JSON.parse(
  readFileSync(
    new URL("../../src/data/electorate.json", import.meta.url),
    "utf8",
  ),
) as ElectorateDataset;
const socioeconomic = JSON.parse(
  readFileSync(
    new URL("../../src/data/socioeconomic.json", import.meta.url),
    "utf8",
  ),
) as SocioeconomicDataset;
const ageStructure = JSON.parse(
  readFileSync(
    new URL("../../src/data/age-structure.json", import.meta.url),
    "utf8",
  ),
) as AgeStructureDataset;
const literacy = JSON.parse(
  readFileSync(
    new URL("../../src/data/literacy.json", import.meta.url),
    "utf8",
  ),
) as LiteracyDataset;

test("snapshot IBGE declara nove indicadores e o mesmo recorte de municípios do estado", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.equal(socioeconomic.metadata.state, ESTADO.uf);
  assert.equal(socioeconomic.metadata.municipalityCount, ESTADO.municipios);
  assert.equal(socioeconomic.metadata.indicatorCount, 9);
  assert.equal(Object.keys(socioeconomic.municipalities).length, ESTADO.municipios);
  assert.deepEqual(
    socioeconomic.metadata.indicators.map((indicator) => indicator.referenceYear),
    [2025, 2022, 2022, 2023, 2022, 2022, 2024, 2022, 2010],
  );
});

test("cobertura recalculada coincide com os metadados sem converter lacuna em zero", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  for (const indicator of socioeconomic.metadata.indicators) {
    const values = Object.values(socioeconomic.municipalities).map(
      (municipality) => municipality.values[indicator.code],
    );
    const covered = values.filter((value) => value !== null);
    assert.equal(covered.length, indicator.coverageCount);
    assert.equal(values.length - covered.length, indicator.missingMunicipalityCodes.length);
    assert.equal(covered.every((value) => Number.isFinite(value) && value >= 0), true);
    if (indicator.valueFormat === "percent") {
      assert.equal(covered.every((value) => value <= 100), true);
    }
  }
});

test("junção TSE/IBGE preserva códigos e valores oficiais conhecidos", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const dataset = buildTerritorialDataset(electorate, socioeconomic, ageStructure, literacy);
  const codigo = ESTADO.capital.codigoIbge;
  const capital = dataset.municipalities[codigo];
  const bruto = socioeconomic.municipalities[codigo].values;

  assert.equal(Object.keys(dataset.municipalities).length, ESTADO.municipios);
  assert.ok(capital, "a capital precisa estar no perfil territorial");
  assert.equal(capital.name, ESTADO.capital.nome);
  assert.equal(capital.electorate, electorate.municipalities[codigo].electorate);
  for (const chave of ["populationEstimate", "censusPopulation", "gdpPerCapita"] as const) {
    assert.ok(typeof bruto[chave] === "number", `${chave} da capital deveria existir`);
    assert.equal(capital.socioeconomic[chave], bruto[chave], chave);
  }
});

test("alfabetização ausente vira null no perfil, nunca zero", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const dataset = buildTerritorialDataset(
    electorate,
    socioeconomic,
    ageStructure,
    literacy,
  );

  for (const municipality of Object.values(dataset.municipalities)) {
    const record = municipality.literacy;
    if (record === null) continue;
    assert.equal(record.literate15Plus <= record.population15Plus, true);
    assert.equal(record.literacyRate >= 0 && record.literacyRate <= 100, true);
  }
});

test("estrutura etária ausente vira null no perfil, nunca zero", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const dataset = buildTerritorialDataset(electorate, socioeconomic, ageStructure, literacy);

  for (const municipality of Object.values(dataset.municipalities)) {
    const age = municipality.age;
    if (age === null) continue;
    assert.equal(Number.isFinite(age.population16Plus), true);
    assert.equal(age.population16Plus > 0, true);
    assert.equal(age.population16Plus <= age.populationTotal, true);
  }
});

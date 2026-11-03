/**
 * Busca territorial: normalização de texto, índice de municípios, CEP/ViaCEP,
 * componentes de endereço do Google e triagem pela caixa geográfica do estado.
 *
 * - Recorte pequeno e fixo de municípios com códigos IBGE reais e eleitorado
 *   arredondado: a busca só usa o eleitorado para desempate. O índice real (do
 *   snapshot) é conferido à parte e pula sem dados gerados.
 * - A capital digitada sem acento tem de achar o próprio código no índice real.
 * - Endereço vizinho com CEP de faixa parecida mas fora do estado é rejeitado.
 * - A caixa geográfica é só triagem: o DF é enclave dentro do retângulo do estado,
 *   então quem decide é o componente de estado do endereço. O centro configurado
 *   e um ponto entre ele e o canto nordeste ficam dentro; um grau além de cada borda, fora.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  CepLookupError,
  parseViaCepResponse,
} from "../../src/services/cep.ts";
import type { MunicipalitySearchOption } from "../../src/types/search.ts";
import { ESTADO } from "../../src/config/estado.ts";
import { BASE_PENDENTE, INSTRUCAO_GERAR } from "./dadosPendentes.ts";
import {
  buildCepLocationLabel,
  classifyTerritorialPlace,
  extractTerritorialAddressParts,
  formatCep,
  getCepDigits,
  isCepQuery,
  isCompleteCep,
  isInsideStateBoundingBox,
  isStateAddress,
  normalizeSearchText,
  resolveMunicipalityFromAddress,
  searchMunicipalities,
} from "../../src/utils/search.ts";

const municipalities: MunicipalitySearchOption[] = [
  { id: "5201405", name: "Aparecida de Goiânia", electorate: 341_000 },
  { id: "5208707", name: "Goiânia", electorate: 1_016_000 },
  { id: "5201108", name: "Anápolis", electorate: 288_000 },
  { id: "5218805", name: "Rio Verde", electorate: 153_000 },
];

const electorateDataset = JSON.parse(
  readFileSync(
    new URL("../../src/data/electorate.json", import.meta.url),
    "utf8",
  ),
) as {
  municipalities: Record<
    string,
    { ibgeCode: string; name: string; electorate: number }
  >;
};

test("normaliza acentos, pontuação e caixa", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.equal(normalizeSearchText("  Aparecida-de-Goiânia/GO "), "aparecida de goiania go");
});

test("busca município sem exigir acentos", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.equal(
    searchMunicipalities("aparecida de goia", municipalities)[0]?.name,
    "Aparecida de Goiânia",
  );
  assert.equal(
    searchMunicipalities("anap", municipalities)[0]?.id,
    "5201108",
  );
});

test("índice real contém todos os municípios pesquisáveis e sem nomes duplicados", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const realMunicipalities = Object.values(
    electorateDataset.municipalities,
  ).map((municipality) => ({
    id: municipality.ibgeCode,
    name: municipality.name,
    electorate: municipality.electorate,
  }));
  const normalizedNames = new Set(
    realMunicipalities.map((municipality) =>
      normalizeSearchText(municipality.name),
    ),
  );

  assert.equal(realMunicipalities.length, ESTADO.municipios);
  assert.equal(normalizedNames.size, ESTADO.municipios);
  assert.equal(
    searchMunicipalities(normalizeSearchText(ESTADO.capital.nome), realMunicipalities)[0]?.id,
    ESTADO.capital.codigoIbge,
  );
});

test("valida e formata CEP", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.equal(getCepDigits("74003-010"), "74003010");
  assert.equal(formatCep("74003010"), "74003-010");
  assert.equal(isCepQuery("74003-010"), true);
  assert.equal(isCompleteCep("74003-010"), true);
  assert.equal(isCompleteCep("74003"), false);
  assert.equal(isCepQuery(ESTADO.capital.nome), false);
});

test("valida respostas do ViaCEP antes de usar o código IBGE", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const result = parseViaCepResponse({
    cep: "74003-010",
    logradouro: "Rua 3",
    complemento: "",
    bairro: "Setor Central",
    localidade: ESTADO.capital.nome,
    uf: ESTADO.uf,
    ibge: ESTADO.capital.codigoIbge,
  });

  assert.equal(result.ibge, ESTADO.capital.codigoIbge);
  assert.throws(
    () => parseViaCepResponse({ erro: "true" }),
    (error: unknown) =>
      error instanceof CepLookupError && error.code === "NOT_FOUND",
  );
  assert.throws(
    () =>
      parseViaCepResponse({
        cep: "70040-010",
        localidade: "Brasília",
        uf: "DF",
        ibge: "5300108",
      }),
    (error: unknown) =>
      error instanceof CepLookupError && error.code === "OUTSIDE_STATE",
  );
});

test("preserva logradouro, bairro e CEP no rótulo territorial", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const label = buildCepLocationLabel({
    cep: "74003-010",
    logradouro: "Rua 3",
    complemento: "lado ímpar",
    bairro: "Setor Central",
    localidade: ESTADO.capital.nome,
    uf: ESTADO.uf,
  });

  assert.equal(label.title, "Rua 3 · Setor Central");
  assert.match(label.address, /Setor Central/);
  assert.match(label.address, /74003-010/);
});

test("extrai o recorte de bairro e endereço dos componentes do Google", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const parts = extractTerritorialAddressParts([
    {
      longText: "Setor Bueno",
      shortText: "St. Bueno",
      types: ["neighborhood"],
    },
    {
      longText: "Avenida T-10",
      shortText: "Av. T-10",
      types: ["route"],
    },
    {
      longText: "74223-060",
      shortText: "74223-060",
      types: ["postal_code"],
    },
  ]);

  assert.deepEqual(parts, {
    cep: "74223-060",
    neighborhood: "Setor Bueno",
    street: "Avenida T-10",
  });
  assert.equal(classifyTerritorialPlace(["neighborhood", "political"], parts), "neighborhood");
  assert.equal(classifyTerritorialPlace(["route"], parts), "address");
});

test("reconhece o estado retornado pelo endereço", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  assert.equal(
    isStateAddress([
      {
        longText: ESTADO.nome,
        shortText: ESTADO.uf,
        types: ["administrative_area_level_1"],
      },
    ]),
    true,
  );
  assert.equal(
    isStateAddress([
      {
        longText: "Santa Catarina",
        shortText: "SC",
        types: ["administrative_area_level_1"],
      },
    ]),
    false,
  );
  assert.equal(isStateAddress([]), null);
});

test("relaciona componente administrativo ao município local", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const result = resolveMunicipalityFromAddress(
    [
      {
        longText: "Goiânia",
        shortText: "Goiânia",
        types: ["administrative_area_level_2"],
      },
    ],
    "Setor Bueno",
    municipalities,
  );

  assert.equal(result?.id, "5208707");
});

test("faz a triagem inicial pela caixa geográfica do estado", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const { north, south, west, east } = ESTADO.limites;
  assert.equal(isInsideStateBoundingBox(ESTADO.centro), true);
  assert.equal(isInsideStateBoundingBox({ lat: (ESTADO.centro.lat + north) / 2, lng: (ESTADO.centro.lng + east) / 2 }), true);
  assert.equal(isInsideStateBoundingBox({ lat: north + 1, lng: ESTADO.centro.lng }), false);
  assert.equal(isInsideStateBoundingBox({ lat: south - 1, lng: ESTADO.centro.lng }), false);
  assert.equal(isInsideStateBoundingBox({ lat: ESTADO.centro.lat, lng: west - 1 }), false);
  assert.equal(isInsideStateBoundingBox({ lat: ESTADO.centro.lat, lng: east + 1 }), false);
});

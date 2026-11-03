/**
 * Validação de runtime dos snapshots (src/data/parsers.ts): todo JSON real passa e
 * sai idêntico (validar não altera dado); placeholders de instalação sem dado, e
 * formatos antigos que já existiram no repositório sem todos os campos do tipo,
 * viram conjuntos vazios e pendentes; arquivo quebrado falha alto dizendo o campo,
 * e número não finito não passa por número; cadastro salvo no navegador fora do
 * formato é descartado em vez de derrubar a tela.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DadoInvalidoError } from "../../src/data/guardas.ts";
import {
  parseAgeStructureDataset,
  parseCampaignRegistrationDataset,
  parseCandidateDataset,
  parseContratoFerramentas,
  parseElectionDataset,
  parseElectorateDataset,
  parseLiteracyDataset,
  parseLocalRegistrations,
  parsePartySpectrumRegistry,
  parsePartyVotesDataset,
  parseSocioeconomicDataset,
} from "../../src/data/parsers.ts";

const json = (relativo: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../${relativo}`, import.meta.url), "utf8"));

const ARQUIVOS: Array<[string, (bruto: unknown) => unknown]> = [
  ["src/data/electorate.json", parseElectorateDataset],
  ["src/data/socioeconomic.json", parseSocioeconomicDataset],
  ["src/data/age-structure.json", parseAgeStructureDataset],
  ["src/data/literacy.json", parseLiteracyDataset],
  ["src/data/election-history.json", parseElectionDataset],
  ["src/data/party-spectrum.json", parsePartySpectrumRegistry],
  ["src/data/party-votes.json", parsePartyVotesDataset],
  ["src/data/candidato/candidata-principal.json", parseCandidateDataset],
  ["src/data/campaign-registrations-demo.json", parseCampaignRegistrationDataset],
  ["shared/agent-tools.json", parseContratoFerramentas],
  ["backend/data/agent-tools.json", parseContratoFerramentas],
];

test("todo snapshot real passa na validação e sai idêntico (validar não altera dado)", () => {
  for (const [arquivo, parse] of ARQUIVOS) {
    const bruto = json(arquivo);
    assert.deepEqual(parse(bruto), bruto, arquivo);
  }
});

test("placeholders de instalação sem dado viram conjuntos vazios e pendentes", () => {
  const eleitorado = parseElectorateDataset(json("scripts/dev/harness/fixtures/electorate-go-pendente.json"));
  assert.deepEqual(eleitorado.municipalities, {});
  assert.equal(eleitorado.metadata.municipalityCount, 0);

  const idade = parseAgeStructureDataset(json("scripts/dev/harness/fixtures/age-structure-go-pendente.json"));
  assert.equal(idade.metadata.status, "pendente");
  const alfabetizacao = parseLiteracyDataset(json("scripts/dev/harness/fixtures/literacy-go-pendente.json"));
  assert.equal(alfabetizacao.metadata.status, "pendente");

  const votos = parsePartyVotesDataset({
    metadata: { state: "GO", status: "pendente", municipalityCount: 0, contestCount: 0 },
    contests: [],
  });
  assert.deepEqual(votos.contests, []);
  const trajetoria = parseCandidateDataset({
    metadata: { schemaVersion: 1, state: "GO", status: "pendente", slug: "candidata-principal", pleitos: 0, anos: [], cargos: [] },
    contests: [],
  });
  assert.equal(trajetoria.metadata.status, "pendente");
  const eleicoes = parseElectionDataset({ metadata: { status: "pendente" }, contests: [] });
  assert.equal(eleicoes.metadata.status, "pendente");
  assert.deepEqual(eleicoes.contests, []);
});

test("arquivo quebrado falha alto, dizendo qual campo", () => {
  const eleitorado = structuredClone(json("src/data/electorate.json")) as {
    municipalities: Record<string, { gender: { female: unknown } }>;
  };
  const [codigo] = Object.keys(eleitorado.municipalities);
  eleitorado.municipalities[codigo].gender.female = "muitas";
  assert.throws(
    () => parseElectorateDataset(eleitorado),
    (erro: unknown) =>
      erro instanceof DadoInvalidoError &&
      erro.message.includes(`municipalities.${codigo}.gender.female`) &&
      erro.message.includes("esperado número"),
  );
  assert.throws(() => parseElectionDataset({ contests: "x" }), DadoInvalidoError);
  assert.throws(() => parsePartySpectrumRegistry(null), DadoInvalidoError);
  assert.throws(
    () => parsePartyVotesDataset({ metadata: { schemaVersion: 1, municipalityCount: Infinity }, contests: [] }),
    DadoInvalidoError,
  );
});

test("cadastros salvos no navegador: registro fora do formato é descartado", () => {
  const base = json("src/data/campaign-registrations-demo.json") as { records: unknown[] };
  const [valido] = base.records;
  assert.deepEqual(parseLocalRegistrations([valido, { id: 1 }, null, "x"]), [valido]);
  assert.deepEqual(parseLocalRegistrations("não é lista"), []);
});

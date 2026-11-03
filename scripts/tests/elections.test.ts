/**
 * Camada de eleições sobre o snapshot oficial (src/data): consistência do snapshot,
 * modelo (participação, quintis, ranking, evolução), troca de pleito e comparação.
 *
 * - Pulado enquanto o ETL não gerou os dados (dadosPendentes.ts).
 * - O conjunto de anos é configurável (scripts/ajustar_anos.py pode remover anos):
 *   valida-se consistência interna, metadata batendo com o conteúdo, nunca quantos e
 *   quais anos existem.
 * - Com snapshot oficial o modelo nunca é nulo (nulo = dado ainda não gerado).
 * - Com um ano só, o pleito "anterior" sem equivalente é sintético (clone quatro anos
 *   antes, sem par para a candidatura analisada); a troca usa qualquer outro pleito.
 * - O próprio pleito nunca entra na lista de comparação, e a auto-comparação nunca
 *   produz candidato comparável, logo nunca evolução falsa.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { AgeStructureDataset } from "../../src/types/ageStructure.ts";
import type { ElectionDataset } from "../../src/types/elections.ts";
import type { ElectorateDataset } from "../../src/types/electorate.ts";
import type { LiteracyDataset } from "../../src/types/literacy.ts";
import type { SocioeconomicDataset } from "../../src/types/socioeconomic.ts";
import {
  buildElectionModel,
  changeElectionComparisonContest,
  changeElectionContest,
  createElectionCsv,
  findComparableCandidate,
  getComparableContests,
  getDefaultElectionState,
  sanitizeElectionState,
} from "../../src/utils/elections/index.ts";
import { buildTerritorialDataset } from "../../src/utils/socioeconomic.ts";
import { ESTADO } from "../../src/config/estado.ts";
import { ELEICOES_PENDENTES, INSTRUCAO_GERAR } from "./dadosPendentes.ts";

function loadData() {
  const elections = JSON.parse(
    readFileSync(
      new URL("../../src/data/election-history.json", import.meta.url),
      "utf8",
    ),
  ) as ElectionDataset;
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
  return {
    elections,
    municipalities: Object.values(
      buildTerritorialDataset(electorate, socioeconomic, ageStructure, literacy)
        .municipalities,
    ),
  };
}

test("snapshot oficial é internamente consistente e cobre todos os municípios do estado em cada pleito", { skip: ELEICOES_PENDENTES ? INSTRUCAO_GERAR : false }, () => {
  const { elections } = loadData();
  assert.ok(elections.contests.length >= 4, "ao menos um ano completo (2 cargos x 2 turnos)");
  assert.equal(elections.metadata.contestCount, elections.contests.length);
  assert.equal(
    elections.metadata.municipalResultCount,
    elections.contests.length * ESTADO.municipios,
  );
  assert.deepEqual(
    elections.metadata.years,
    [...new Set(elections.contests.map((contest) => contest.electionYear))].sort(),
  );
  for (const contest of elections.contests) {
    assert.equal(contest.municipalityCount, ESTADO.municipios);
    assert.equal(Object.keys(contest.municipalities).length, ESTADO.municipios);
    assert.equal(
      contest.candidates.reduce((total, candidate) => total + candidate.stateVotes, 0),
      contest.stateValidVotes,
    );
  }
});

test("estado salvo inválido volta para uma série oficial existente", { skip: ELEICOES_PENDENTES ? INSTRUCAO_GERAR : false }, () => {
  const { elections } = loadData();
  assert.deepEqual(
    sanitizeElectionState(
      { contestId: "inexistente", candidateId: "x" },
      elections,
    ),
    getDefaultElectionState(elections),
  );
});

test("modelo calcula participação, quintis, ranking e evolução em pontos percentuais", { skip: ELEICOES_PENDENTES ? INSTRUCAO_GERAR : false }, () => {
  const { elections, municipalities } = loadData();
  const base = getDefaultElectionState(elections);
  const state = { ...base, metricId: "swing" as const };
  const model = buildElectionModel(elections, municipalities, state);
  assert.ok(model);
  assert.equal(model.allItems.length, ESTADO.municipios);
  assert.equal(
    model.bandCounts.reduce((total, count) => total + count, 0),
    ESTADO.municipios,
  );
  const capital = model.allItems.find(
    (item) => item.municipality.ibgeCode === ESTADO.capital.codigoIbge,
  );
  assert.ok(capital);
  assert.equal(
    Number(capital.value.toFixed(8)),
    Number((capital.sharePct - capital.comparisonSharePct).toFixed(8)),
  );
});

test("troca de pleito escolhe uma candidatura comparável e exporta a série municipal", { skip: ELEICOES_PENDENTES ? INSTRUCAO_GERAR : false }, () => {
  const { elections, municipalities } = loadData();
  const initial = getDefaultElectionState(elections);
  const target =
    elections.contests.find(
      (contest) =>
        contest.electionYear !== elections.contests[0].electionYear &&
        contest.officeCode === elections.contests[0].officeCode &&
        contest.round === elections.contests[0].round,
    ) ?? elections.contests.find((contest) => contest.id !== elections.contests[0].id);
  assert.ok(target);
  const changed = changeElectionContest(initial, target.id, elections);
  assert.ok(target.candidates.some((candidate) => candidate.id === changed.candidateId));
  const modelTrocado = buildElectionModel(elections, municipalities, changed);
  assert.ok(modelTrocado);
  const csv = createElectionCsv(modelTrocado);
  assert.equal(csv.startsWith("\uFEFF"), true);
  assert.match(csv, /"participacao_pct"/);
  assert.match(csv, /"diferenca_pontos_percentuais"/);
  assert.equal(csv.trim().split("\n").length, ESTADO.municipios + 1);
});

test("sem candidatura equivalente a comparação é nula e a evolução fica indisponível", { skip: ELEICOES_PENDENTES ? INSTRUCAO_GERAR : false }, () => {
  const { elections, municipalities } = loadData();
  const source = elections.contests[elections.contests.length - 1];
  assert.ok(source.candidates.length >= 2);
  const analisado = source.candidates[0];
  const outroPartido = source.candidates.find(
    (candidate) =>
      candidate.party !== analisado.party &&
      candidate.ballotName !== analisado.ballotName &&
      candidate.fullName !== analisado.fullName,
  );
  assert.ok(outroPartido);
  const target = {
    ...source,
    id: `${source.electionYear - 4}-${source.officeCode}-${source.round}`,
    electionYear: source.electionYear - 4,
    candidates: [{ ...outroPartido, id: `${outroPartido.id}-anterior` }],
  };
  assert.equal(findComparableCandidate(analisado, target), null);
  assert.equal(
    findComparableCandidate(outroPartido, target)?.party,
    outroPartido.party,
  );

  const eleicoesComAnterior = {
    ...elections,
    contests: [...elections.contests, target],
  };
  const base = getDefaultElectionState(eleicoesComAnterior);
  const model = buildElectionModel(eleicoesComAnterior, municipalities, {
    ...base,
    contestId: source.id,
    candidateId: analisado.id,
    metricId: "swing",
    comparisonContestId: target.id,
    comparisonCandidateId: null,
  });
  assert.ok(model);
  assert.equal(model.comparisonCandidate, null);
  assert.equal(model.metricId, "share");
  assert.equal(model.metricShortLabel, "% dos votos válidos");

  const csv = createElectionCsv(model);
  const lines = csv.trim().split("\n");
  assert.equal(lines.length, ESTADO.municipios + 1);
  assert.match(lines[1], /"";"";"";"";"";"";""/);
});

test("o próprio pleito fica fora da lista de comparação", { skip: ELEICOES_PENDENTES ? INSTRUCAO_GERAR : false }, () => {
  const { elections } = loadData();
  let algumComparavel = false;
  for (const contest of elections.contests) {
    const comparable = getComparableContests(elections, contest);
    assert.ok(comparable.every((item) => item.id !== contest.id));
    if (comparable.length > 0) algumComparavel = true;
  }
  assert.ok(
    algumComparavel || elections.metadata.years.length <= 1,
    "com mais de um ano, algum pleito precisa ter comparável",
  );
  const state = getDefaultElectionState(elections);
  const forced = changeElectionComparisonContest(state, state.contestId, elections);
  if (forced.comparisonContestId === state.contestId) {
    assert.equal(forced.comparisonCandidateId, null);
  }
});

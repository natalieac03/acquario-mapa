/**
 * Régua de aceitação do pipeline: se a soma dos municípios não reproduz o total
 * oficial da eleição, a agregação está errada e nada construído em cima dela vale.
 * É a fronteira entre "o pipeline roda" e "o pipeline está certo"; fica atrás do
 * gate de dados (sem gerar_dados.sh não há o que conferir).
 *
 * - Consistência interna vale para TODOS os pleitos processados, não só para os
 *   que têm total oficial configurado.
 * - Total configurado de outra candidatura (resto de instalação anterior) não pode
 *   passar calado; ano configurado ausente do snapshot é desalinhamento com o ETL.
 * - O número oficial só é conferido quando configurado: exigir um valor inventado
 *   seria pior que não ter. Totais ainda vindos da imprensa fazem o teste se
 *   ANUNCIAR pulado com os anos pendentes, em vez de um vermelho permanente que
 *   esconderia a próxima falha de verdade.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { CandidateDataset } from "../../src/types/candidate/index.ts";
import { buildContestMetrics } from "../../src/utils/opportunity.ts";
import { BASE_PENDENTE, INSTRUCAO_GERAR } from "./dadosPendentes.ts";

type TotalOficial = {
  ano: number;
  nomeCompleto?: string;
  cargo: string;
  codigoCargo: number;
  turno: number;
  municipio: string | null;
  numero: string | null;
  partido: string;
  sqCandidato: string | null;
  nomeUrna: string;
  votosOficiais: number;
  conferidoNoTse: boolean;
};

const CONFIG = JSON.parse(
  readFileSync(
    new URL("../../src/config/totais-oficiais.json", import.meta.url),
    "utf8",
  ),
) as { eleicoes: TotalOficial[] };

function carregarCandidatura(): CandidateDataset {
  return JSON.parse(
    readFileSync(
      new URL("../../src/data/candidato/candidata-principal.json", import.meta.url),
      "utf8",
    ),
  ) as CandidateDataset;
}

const SEM_TOTAIS = CONFIG.eleicoes.length === 0;
const PULAR = BASE_PENDENTE
  ? INSTRUCAO_GERAR
  : SEM_TOTAIS
    ? "nenhum total oficial configurado em src/config/totais-oficiais.json"
    : false;

test("em todo pleito do snapshot, a soma dos municípios fecha com o total estadual", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const dataset = carregarCandidatura();
  assert.ok(dataset.contests.length > 0, "o snapshot da candidatura está vazio");
  for (const contest of dataset.contests) {
    const metricas = buildContestMetrics(contest, null);
    assert.equal(
      metricas.votosSomados,
      metricas.votosNoEstado,
      `${contest.electionYear}/${contest.officeCode}: soma dos municípios ` +
        `(${metricas.votosSomados}) ≠ total do snapshot (${metricas.votosNoEstado}).`,
    );
  }
});

test("os totais oficiais configurados são da candidatura processada", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const dataset = carregarCandidatura();
  const nomes = new Set(dataset.contests.map((contest) => contest.candidatura.nomeCompleto));
  for (const esperado of CONFIG.eleicoes) {
    assert.ok(
      esperado.nomeCompleto && nomes.has(esperado.nomeCompleto),
      `totais-oficiais.json tem ${esperado.ano} (${esperado.cargo}) de ` +
        `"${esperado.nomeCompleto}", mas a candidatura processada é ` +
        `${[...nomes].join(", ")}.`,
    );
  }
});

test("a soma dos municípios reproduz o total oficial de cada eleição", { skip: PULAR }, () => {
  const dataset = carregarCandidatura();

  for (const esperado of CONFIG.eleicoes) {
    const contest = dataset.contests.find(
      (item) =>
        item.electionYear === esperado.ano &&
        item.officeCode === esperado.codigoCargo &&
        item.round === esperado.turno,
    );

    assert.ok(
      contest,
      `Eleição ${esperado.ano} (${esperado.cargo}) está em totais-oficiais.json ` +
        "mas não existe no snapshot. Confira CANDIDATA_ANOS em campanha.conf.",
    );

    const metricas = buildContestMetrics(contest, null);
    assert.equal(
      metricas.votosSomados,
      metricas.votosNoEstado,
      `${esperado.ano}: a soma dos municípios (${metricas.votosSomados}) não bate ` +
        `com o total do snapshot (${metricas.votosNoEstado}).`,
    );
    assert.equal(
      metricas.votosSomados,
      esperado.votosOficiais,
      `${esperado.ano}: apurado ${metricas.votosSomados}, oficial ` +
        `${esperado.votosOficiais}. Divergência aqui invalida toda a análise ` +
        "construída em cima deste pleito.",
    );
  }
});

test("a candidatura processada é a certa, por número e partido", { skip: PULAR }, () => {
  const dataset = carregarCandidatura();

  for (const esperado of CONFIG.eleicoes) {
    const contest = dataset.contests.find(
      (item) =>
        item.electionYear === esperado.ano &&
        item.officeCode === esperado.codigoCargo &&
        item.round === esperado.turno,
    );
    if (!contest) continue;

    assert.equal(
      contest.candidatura.partido,
      esperado.partido,
      `${esperado.ano}: partido processado (${contest.candidatura.partido}) ` +
        `difere do configurado (${esperado.partido}) — pode ser homônimo.`,
    );

    if (esperado.numero) {
      assert.equal(
        contest.candidatura.numero,
        esperado.numero,
        `${esperado.ano}: número na urna processado (${contest.candidatura.numero}) ` +
          `difere do configurado (${esperado.numero}).`,
      );
    }
  }
});

test("nenhum município aparece duas vezes no mesmo pleito", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const dataset = carregarCandidatura();
  for (const contest of dataset.contests) {
    const codigos = Object.keys(contest.municipios);
    assert.equal(
      new Set(codigos).size,
      codigos.length,
      `${contest.id}: município duplicado — a agregação somaria em dobro.`,
    );
  }
});

test("votos do candidato nunca superam os válidos do próprio município", { skip: BASE_PENDENTE ? INSTRUCAO_GERAR : false }, () => {
  const dataset = carregarCandidatura();
  for (const contest of dataset.contests) {
    for (const [ibge, municipio] of Object.entries(contest.municipios)) {
      if (municipio.validos <= 0) continue;
      assert.ok(
        municipio.votos <= municipio.validos,
        `${contest.id} / ${ibge}: ${municipio.votos} votos com apenas ` +
          `${municipio.validos} válidos. Denominador de outro cargo ou turno?`,
      );
    }
  }
});

const NAO_CONFERIDOS = CONFIG.eleicoes
  .filter((item) => !item.conferidoNoTse)
  .map((item) => item.ano);

test(
  "os totais oficiais estão conferidos no TSE",
  {
    skip: SEM_TOTAIS
      ? "sem totais configurados"
      : NAO_CONFERIDOS.length > 0
        ? `totais de ${NAO_CONFERIDOS.join(", ")} ainda vêm da imprensa — ` +
          "confira no pacote oficial do TSE, preencha sqCandidato e marque " +
          '"conferidoNoTse": true em src/config/totais-oficiais.json'
        : false,
  },
  () => {
    assert.deepEqual(NAO_CONFERIDOS, []);
  },
);

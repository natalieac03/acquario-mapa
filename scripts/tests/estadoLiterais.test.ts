import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

/**
 * Nenhum FATO do estado escrito como literal fora da configuração.
 *
 * O `estado.test.ts` vizinho guarda contra sobras do estado ANTERIOR (o RS
 * apareceu seis vezes — a sexta foi o validador de CEP do backend exigindo
 * faixas gaúchas com mensagem falando de Goiás). Este aqui guarda o outro
 * lado: fatos do estado ATUAL espalhados como literal — `= "GO"`, `= 246`,
 * `"5208707"`, "Goiás" em mensagem — que virarão os resquícios da PRÓXIMA
 * migração. As duas metades do mesmo defeito, testadas separadas porque
 * falham em momentos diferentes: uma na chegada, outra na saída.
 *
 * O que fica de fora, e por quê:
 * - `config/estado.ts`, `scripts/estado.py`, `backend/app/estado.py`: são a
 *   própria configuração;
 * - fixtures de teste (`scripts/tests/*_fixture.py`, `candidato_fixture.py`):
 *   sintetizam dado GO de propósito e dizem isso em comentário;
 * - `src/data`: é dado, não código.
 */

function raiz(relativo: string): string {
  return fileURLToPath(new URL(`../../${relativo}`, import.meta.url));
}

const PROPRIA_CONFIG = new Set([
  "src/config/estado.ts",
  "scripts/estado.py",
  "backend/app/estado.py",
]);

function ehFixture(caminho: string): boolean {
  // Testes .test.ts também montam cenários goianos de propósito, com códigos
  // IBGE reais para validar a junção TSE/IBGE contra valores oficiais
  // conhecidos. Fixture com fato real é o método da casa, não vazamento.
  if (/scripts\/tests\/[A-Za-z]+\.test\.ts$/.test(caminho)) return true;
  if (/backend\/tests\//.test(caminho)) return true;
  // O harness de desenvolvimento (scripts/dev) também sintetiza dado goiano
  // de propósito: são exemplos visuais para conferir acentuação e formato,
  // não caminhos de produção.
  return (
    /scripts\/tests\/[a-z_]*fixture\.py$/.test(caminho) ||
    caminho === "scripts/candidato_fixture.py" ||
    caminho.startsWith("scripts/dev/")
  );
}

function fontes(): string[] {
  const resultado: string[] = [];
  const visitar = (dir: string) => {
    for (const nome of readdirSync(raiz(dir))) {
      const relativo = `${dir}/${nome}`;
      if (relativo === "src/data" || relativo === "backend/data") continue;
      if (nome === "node_modules" || nome === "__pycache__") continue;
      if (statSync(raiz(relativo)).isDirectory()) visitar(relativo);
      else if (/\.(ts|tsx|py)$/.test(nome)) resultado.push(relativo);
    }
  };
  visitar("src");
  visitar("scripts");
  visitar("backend");
  return resultado.filter(
    (caminho) => !PROPRIA_CONFIG.has(caminho) && !ehFixture(caminho),
  );
}

// Assinaturas PRECISAS, para o contrato não disparar em falso e acabar
// desligado: atribuição de constante, não qualquer menção.
const ASSINATURAS = [
  { padrao: /\b(?:STATE|UF)\s*(?::\s*[\w[\]| ]+)?\s*=\s*"GO"/, rotulo: 'atribuição literal de UF "GO"' },
  { padrao: /\bEXPECTED_MUNICIPALITIES\s*=\s*246\b/, rotulo: "contagem de municípios como literal" },
  { padrao: /\bSTATE_IBGE_CODE\s*=\s*"52"/, rotulo: "código IBGE do estado como literal" },
  { padrao: /"5208707"/, rotulo: "código IBGE da capital como literal" },
];

test("nenhum fato do estado como literal fora da configuração", () => {
  for (const arquivo of fontes()) {
    if (arquivo.endsWith("estadoLiterais.test.ts")) continue;
    const texto = readFileSync(raiz(arquivo), "utf-8");
    for (const { padrao, rotulo } of ASSINATURAS) {
      assert.ok(
        !padrao.test(texto),
        `${arquivo}: ${rotulo}. A fonte é config/estado.ts (frontend), ` +
          "scripts/estado.py (ETL) ou backend/app/estado.py (API).",
      );
    }
  }
});

test("mensagens de interface não escrevem o nome do estado como texto fixo", () => {
  // Só strings — comentário explicando história pode citar Goiás; mensagem
  // que o usuário vê, não. O padrão pega "Goiás" e "Goiânia" entre aspas ou
  // em texto JSX simples de uma linha.
  const padrao = /["'`>][^"'`<\n]*Goi[âa]/;
  const excecoes = new Set([
    // exemplo de formato em comentário de tipo, não vai para a tela
    "src/utils/reportModel.ts",
    "src/utils/exportPdf.ts",
    "src/utils/state.ts",
  ]);
  for (const arquivo of fontes()) {
    if (!arquivo.startsWith("src/")) continue;
    if (excecoes.has(arquivo) || arquivo.endsWith("estadoLiterais.test.ts")) continue;
    const texto = readFileSync(raiz(arquivo), "utf-8");
    const linhas = texto.split("\n").filter((linha) => {
      const semComentario = linha.replace(/^\s*(\/\/|\*|\/\*).*$/, "");
      return padrao.test(semComentario);
    });
    assert.equal(
      linhas.length,
      0,
      `${arquivo} escreve o nome do estado em texto de interface: ` +
        `${linhas[0]?.trim().slice(0, 70)} — use ESTADO.nome / ESTADO.capital.nome.`,
    );
  }
});

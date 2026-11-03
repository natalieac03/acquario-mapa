/**
 * Nome de snapshot não carrega sigla de estado: nome fixo, conteúdo variável.
 *
 * - Mesma regra do snapshot da candidatura: electorate.json é o eleitorado deste
 *   estado, seja ele qual for. Imports estáticos do frontend não se parametrizam em
 *   build, então a sigla no nome obrigaria a um grep manual na troca de estado.
 * - Vale para a sigla de QUALQUER estado, não só a configurada: sobra de outra
 *   instalação é o mesmo defeito.
 * - Varre src/, scripts/, backend/ e gerar_dados.sh quando existe: ele chama os ETLs
 *   com --out, e uma sobra ali faria o código ler um nome e o gerador escrever outro.
 * - O que fica fora da varredura é dado com motivo (FORA_DA_VARREDURA, PASTAS_FORA);
 *   motivo vazio reprova.
 * - O disco também é conferido; árvore sem src/data é ausência, não sufixo errado.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ESTADO } from "../../src/config/estado.ts";
import { casa, semMotivo, type Excecao } from "./excecoes.ts";

const FORA_DA_VARREDURA: readonly Excecao[] = [
  {
    arquivo: "scripts/tests/nomesDeSnapshot.test.ts",
    motivo: "Este teste traz exemplos de nome com sufixo de estado para provar que a regra os pega.",
  },
];

const PASTAS_FORA: readonly Excecao[] = [
  { arquivo: "src/data", motivo: "Snapshots gerados: o nome deles é conferido no teste do disco, não aqui." },
  { arquivo: "backend/data", motivo: "Cópia dos snapshots para a API, conferida pelo teste de espelho." },
  { arquivo: "**/node_modules", motivo: "Dependências de terceiros." },
  { arquivo: "**/__pycache__", motivo: "Bytecode gerado pelo Python." },
];

test("toda exceção da varredura de nomes de snapshot tem motivo", () => {
  assert.deepEqual(semMotivo({ FORA_DA_VARREDURA, PASTAS_FORA }), []);
});

function raiz(relativo: string): string {
  return fileURLToPath(new URL(`../../${relativo}`, import.meta.url));
}

function existe(relativo: string): boolean {
  try {
    statSync(raiz(relativo));
    return true;
  } catch {
    return false;
  }
}

function fontes(): string[] {
  const resultado: string[] = [];
  const visitar = (dir: string) => {
    for (const nome of readdirSync(raiz(dir))) {
      const relativo = `${dir}/${nome}`;
      if (casa(PASTAS_FORA, relativo)) continue;
      if (statSync(raiz(relativo)).isDirectory()) visitar(relativo);
      else if (/\.(ts|tsx|py|sh)$/.test(nome)) resultado.push(relativo);
    }
  };
  visitar("src");
  visitar("scripts");
  visitar("backend");
  if (existe("gerar_dados.sh")) resultado.push("gerar_dados.sh");
  return resultado;
}

test("nenhum caminho de snapshot carrega sigla de estado — de QUALQUER estado", () => {
  const sufixo = /[A-Za-z0-9_]+-(a[clpm]|ba|ce|df|es|go|ma|m[gst]|p[abeir]|r[jnors]|s[cep]|to)\.json/g;
  for (const arquivo of fontes()) {
    if (casa(FORA_DA_VARREDURA, arquivo)) continue;
    const achados = readFileSync(raiz(arquivo), "utf-8").match(sufixo);
    assert.equal(
      achados,
      null,
      `${arquivo} referencia ${achados?.[0]} — snapshots têm nome fixo; ` +
        "a sigla do estado vive em config/estado.ts, não no nome do arquivo.",
    );
  }
});

test("os snapshots no disco também estão sem sufixo", () => {
  if (!existe("src/data")) return;
  const sufixo = new RegExp(`-${ESTADO.uf.toLowerCase()}\\.json$`);
  for (const nome of readdirSync(raiz("src/data"))) {
    assert.ok(
      !sufixo.test(nome),
      `src/data/${nome} ainda tem o sufixo do estado no nome.`,
    );
  }
});

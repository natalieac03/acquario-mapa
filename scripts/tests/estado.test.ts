/**
 * Estado fixo no código e paridade da configuração de estado.
 *
 * - Varre src/ atrás da sigla ou do nome do estado configurado soltos entre aspas
 *   (ESTADO.uf em qualquer caixa, ESTADO.nome); só entre aspas, para palavras como
 *   "errors" não darem falso positivo. Comentários são
 *   tirados antes (texto explicativo pode citar o problema). Exceção é dado com motivo
 *   (PERMITIDOS). Falhou? Não relaxe a regra: use STATE_UF de src/utils/state.ts.
 * - Nenhum desses resquícios quebra build, tipo ou lint: falham em silêncio.
 * - O nome normalizado (o que a busca compara) é o rótulo sem acento e minúsculo.
 * - O arquivo de locais carregado é montado de STATE_UF: trocar a constante sem
 *   regerar os dados é apontado aqui; sem pasta de dados ou sem ETL, nada a conferir.
 * - src/config/estado.ts, scripts/estado.py e backend/app/estado.py (gerados pelo
 *   aplicador do conf) dizem a mesma coisa, e a capital pertence ao estado.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { ESTADO } from "../../src/config/estado.ts";
import { casa, semMotivo, type Excecao } from "./excecoes.ts";
import {
  STATE_LABEL,
  STATE_NAME_NORMALIZED,
  STATE_UF,
  STATE_UF_UPPER,
} from "../../src/utils/state.ts";

const RAIZ = new URL("../../src", import.meta.url).pathname;

const PERMITIDOS: readonly Excecao[] = [
  { arquivo: "config/estado.ts", motivo: "É a fonte: gerado do campanha.conf com a sigla e o nome do estado." },
];

test("toda exceção da varredura de siglas tem motivo", () => {
  assert.deepEqual(semMotivo({ PERMITIDOS }), []);
});

function arquivosFonte(pasta: string, prefixo = ""): string[] {
  const encontrados: string[] = [];
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    const relativo = prefixo ? `${prefixo}/${nome}` : nome;
    if (statSync(caminho).isDirectory()) {
      encontrados.push(...arquivosFonte(caminho, relativo));
    } else if (/\.tsx?$/.test(nome)) {
      encontrados.push(relativo);
    }
  }
  return encontrados;
}

function semComentarios(codigo: string): string {
  return codigo
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

test("nenhuma sigla de estado solta no código-fonte", () => {
  const suspeitos: string[] = [];
  const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const nomes = [ESTADO.uf, ESTADO.uf.toLowerCase(), ESTADO.nome, ESTADO.nome.toLowerCase()];
  const padrao = new RegExp(`["'\`](${nomes.map(escapar).join("|")})["'\`]`);

  for (const relativo of arquivosFonte(RAIZ)) {
    if (casa(PERMITIDOS, relativo)) continue;
    const codigo = semComentarios(
      readFileSync(join(RAIZ, relativo), "utf8"),
    );
    for (const [numero, linha] of codigo.split("\n").entries()) {
      if (padrao.test(linha)) {
        suspeitos.push(`${relativo}:${numero + 1}: ${linha.trim()}`);
      }
    }
  }

  assert.deepEqual(
    suspeitos,
    [],
    `Sigla de estado fixa no código. Use STATE_UF de src/utils/state.ts:\n${suspeitos.join("\n")}`,
  );
});

test("as constantes de estado são coerentes entre si", () => {
  assert.equal(STATE_UF, ESTADO.uf.toLowerCase());
  assert.equal(STATE_UF_UPPER, STATE_UF.toUpperCase());
  assert.equal(STATE_LABEL, ESTADO.nome);
  assert.equal(
    STATE_NAME_NORMALIZED,
    STATE_LABEL.normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase(),
  );
});

test("o arquivo de locais que o app carrega é o do estado configurado", () => {
  const esperado = `places-${STATE_UF}.json`;
  const pasta = new URL("../../src/data/polling", import.meta.url).pathname;
  let existentes: string[] = [];
  try {
    existentes = readdirSync(pasta).filter((nome) =>
      nome.startsWith("places-"),
    );
  } catch {
    return;
  }
  if (existentes.length === 0) return;
  assert.ok(
    existentes.includes(esperado),
    `O app vai procurar ${esperado}, mas em src/data/polling existe: ${existentes.join(", ")}`,
  );
});

type EstadoPython = {
  uf: string;
  codigoIbge: string;
  municipios: number;
  capitalNome: string;
  capitalIbge: string;
  cepFaixas: Array<[number, number]>;
};

function lerEstadoPython(relativo: string): EstadoPython {
  const texto = readFileSync(new URL(`../../${relativo}`, import.meta.url), "utf8");
  const valor = (nome: string) => {
    const achado = texto.match(new RegExp(`^${nome}: Final\\[[^\\]]+\\] = (.+)$`, "m"));
    assert.ok(achado, `${relativo}: ${nome} ausente`);
    return achado[1].trim();
  };
  const literal = (nome: string) => JSON.parse(valor(nome)) as string;
  const bloco = texto.match(/^CEP_FAIXAS: [^=]+= \(\n([\s\S]*?)\n\)/m);
  assert.ok(bloco, `${relativo}: CEP_FAIXAS ausente`);
  const cepFaixas = [...bloco[1].matchAll(/\(([\d_]+), ([\d_]+)\)/g)].map(
    ([, inicio, fim]) => [Number(inicio.replaceAll("_", "")), Number(fim.replaceAll("_", ""))] as [number, number],
  );
  return {
    uf: literal("UF"),
    codigoIbge: literal("CODIGO_IBGE"),
    municipios: Number(valor("MUNICIPIOS")),
    capitalNome: literal("CAPITAL_NOME"),
    capitalIbge: literal("CAPITAL_IBGE"),
    cepFaixas,
  };
}

test("estado.ts, scripts/estado.py e backend/app/estado.py dizem a mesma coisa", async () => {
  const { ESTADO } = await import("../../src/config/estado.ts");
  const esperado: EstadoPython = {
    uf: ESTADO.uf,
    codigoIbge: ESTADO.codigoIbge,
    municipios: ESTADO.municipios,
    capitalNome: ESTADO.capital.nome,
    capitalIbge: ESTADO.capital.codigoIbge,
    cepFaixas: ESTADO.cepFaixas.map(([inicio, fim]) => [inicio, fim] as [number, number]),
  };
  for (const arquivo of ["scripts/estado.py", "backend/app/estado.py"]) {
    assert.deepEqual(lerEstadoPython(arquivo), esperado, arquivo);
  }
  assert.ok(esperado.capitalIbge.startsWith(esperado.codigoIbge));
});

/**
 * Nenhum FATO do estado atual escrito como literal fora da configuração.
 *
 * - Metade complementar de estado.test.ts (sobras do estado anterior, na chegada):
 *   aqui, fatos do estado atual como literal, os resquícios da PRÓXIMA migração.
 * - Assinaturas PRECISAS (atribuição de constante, não menção): contrato que dispara
 *   em falso acaba desligado. Nome do estado só em string de src/.
 * - Tudo que fica fora (configuração, dado, testes e fixtures com códigos reais de
 *   propósito, scripts/dev) é dado com motivo (excecoes.ts); motivo vazio reprova.
 * - Nomes usam Estado/estado/uf, nunca a sigla do estado anterior em nenhuma posição,
 *   em src/, scripts/ e backend/app/; só a isca do fixture escapa (ISCAS). A sigla vai
 *   aqui como classe de caractere ou concatenada, para a regra não casar consigo.
 * - gerar_dados.sh tira a UF de scripts/estado.py ("_" conta como vizinho, sem \b).
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ESTADO } from "../../src/config/estado.ts";
import { casa, semMotivo, type Excecao } from "./excecoes.ts";

function raiz(relativo: string): string {
  return fileURLToPath(new URL(`../../${relativo}`, import.meta.url));
}

const PROPRIA_CONFIG: readonly Excecao[] = [
  { arquivo: "src/config/estado.ts", motivo: "É a fonte dos fatos do estado no frontend (gerada do campanha.conf)." },
  { arquivo: "scripts/estado.py", motivo: "É a fonte dos fatos do estado no ETL (gerada do campanha.conf)." },
  { arquivo: "backend/app/estado.py", motivo: "É a fonte dos fatos do estado na API (gerada do campanha.conf)." },
];

const FIXTURES: readonly Excecao[] = [
  {
    arquivo: "scripts/tests/*.test.ts",
    motivo: "Testes montam cenários com códigos IBGE reais de propósito, para validar a junção TSE/IBGE contra valores oficiais.",
  },
  { arquivo: "scripts/tests/*fixture.py", motivo: "Fixtures sintéticos do ETL usam códigos e siglas reais para exercitar a validação." },
  { arquivo: "backend/tests/**", motivo: "Testes da API semeiam municípios e estado reais para conferir as regras contra eles." },
  { arquivo: "scripts/dev/**", motivo: "Ferramentas de desenvolvimento e exemplos visuais; não vão para a aplicação nem para o ETL." },
];

const PASTAS_FORA: readonly Excecao[] = [
  { arquivo: "src/data", motivo: "Snapshot gerado pelo ETL: é dado, não código." },
  { arquivo: "backend/data", motivo: "Cópia dos snapshots para a API: é dado, não código." },
  { arquivo: "**/node_modules", motivo: "Dependências de terceiros." },
  { arquivo: "**/__pycache__", motivo: "Bytecode gerado pelo Python." },
];

test("toda exceção das varreduras de literais tem motivo", () => {
  assert.deepEqual(semMotivo({ PROPRIA_CONFIG, FIXTURES, PASTAS_FORA }), []);
});

function fontes(): string[] {
  const resultado: string[] = [];
  const visitar = (dir: string) => {
    for (const nome of readdirSync(raiz(dir))) {
      const relativo = `${dir}/${nome}`;
      if (casa(PASTAS_FORA, relativo)) continue;
      if (statSync(raiz(relativo)).isDirectory()) visitar(relativo);
      else if (/\.(ts|tsx|py)$/.test(nome)) resultado.push(relativo);
    }
  };
  visitar("src");
  visitar("scripts");
  visitar("backend");
  return resultado.filter(
    (caminho) => !casa(PROPRIA_CONFIG, caminho) && !casa(FIXTURES, caminho),
  );
}

const ASSINATURAS = [
  {
    padrao: new RegExp(`\\b(?:STATE|UF)\\s*(?::\\s*[\\w[\\]| ]+)?\\s*=\\s*"${ESTADO.uf}"`),
    rotulo: `atribuição literal de UF "${ESTADO.uf}"`,
  },
  {
    padrao: new RegExp(`\\bEXPECTED_MUNICIPALITIES\\s*=\\s*${ESTADO.municipios}\\b`),
    rotulo: "contagem de municípios como literal",
  },
  {
    padrao: new RegExp(`\\bSTATE_IBGE_CODE\\s*=\\s*"${ESTADO.codigoIbge}"`),
    rotulo: "código IBGE do estado como literal",
  },
  { padrao: new RegExp(`"${ESTADO.capital.codigoIbge}"`), rotulo: "código IBGE da capital como literal" },
];

test("nenhum fato do estado como literal fora da configuração", () => {
  for (const arquivo of fontes()) {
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
  const padrao = /["'`>][^"'`<\n]*Goi[âa]/;
  for (const arquivo of fontes()) {
    if (!arquivo.startsWith("src/")) continue;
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

const ISCAS: readonly (Excecao & { readonly trecho: string })[] = [
  {
    arquivo: "scripts/tests/tse_history_fixture.py",
    trecho: "_r" + "s.csv",
    motivo: "Isca do fixture: um CSV com a sigla do estado anterior que o processador tem de ignorar.",
  },
];

test("toda isca da varredura de sigla antiga tem motivo", () => {
  assert.deepEqual(semMotivo({ ISCAS }), []);
});

test("nenhum nome com a sigla do estado anterior em src/, scripts/ e backend/app/", () => {
  const ENCONTRAR = [
    { padrao: /R[s][A-Z]/g, rotulo: "sigla seguida de maiúscula (camelCase)" },
    { padrao: /[a-z]R[s]\b/g, rotulo: "sigla no fim de camelCase" },
    { padrao: /_r[s]_/g, rotulo: "sigla no meio de snake_case" },
    { padrao: /_r[s](?![A-Za-z0-9_])[^\s"'`]*/g, rotulo: "sigla no fim de snake_case" },
    { padrao: /-r[s]-/g, rotulo: "sigla em nome de arquivo" },
  ];
  const arquivos: string[] = [];
  const visitar = (dir: string) => {
    for (const nome of readdirSync(raiz(dir))) {
      const relativo = `${dir}/${nome}`;
      if (casa(PASTAS_FORA, relativo)) continue;
      if (statSync(raiz(relativo)).isDirectory()) visitar(relativo);
      else if (/\.(ts|tsx|py|sh|mjs)$/.test(nome)) arquivos.push(relativo);
    }
  };
  visitar("src");
  visitar("scripts");
  visitar("backend/app");
  const achados: string[] = [];
  for (const arquivo of arquivos) {
    const iscas = ISCAS.filter((isca) => isca.arquivo === arquivo).map((isca) => isca.trecho);
    readFileSync(raiz(arquivo), "utf8")
      .split("\n")
      .forEach((linha, indice) => {
        if (/^\s*(\/\/|\*|\/\*|#)/.test(linha)) return;
        for (const { padrao, rotulo } of ENCONTRAR) {
          for (const casada of linha.matchAll(padrao)) {
            if (iscas.some((trecho) => casada[0].startsWith(trecho))) continue;
            achados.push(`${arquivo}:${indice + 1} (${rotulo}): ${linha.trim()}`);
          }
        }
      });
  }
  assert.deepEqual(achados, []);
});

test("gerar_dados.sh não escreve a UF como literal", () => {
  const achados = readFileSync(raiz("gerar_dados.sh"), "utf8")
    .split("\n")
    .map((linha, indice) => ({ linha, numero: indice + 1 }))
    .filter(({ linha }) => /(?<![A-Za-z])GO(?![A-Za-z])|_go\./.test(linha))
    .map(({ linha, numero }) => `gerar_dados.sh:${numero}: ${linha.trim()}`);
  assert.deepEqual(achados, []);
});

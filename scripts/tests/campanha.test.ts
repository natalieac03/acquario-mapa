/**
 * Protege o contrato coringa da candidatura: campanha.conf (editado à mão) e
 * src/config/candidata.ts (gerado pelo aplicador) têm de concordar; se divergem, a tela
 * mostra uma candidatura e o conf descreve outra, sem erro nenhum.
 *
 * - A interface só importa candidatura pelo alias fixo candidata-principal.json; import
 *   por nome faria a troca de candidatura voltar a ser um grep por nome próprio.
 * - Nenhum nome da candidatura em src (texto, comentário, o que for), exceto dados e o
 *   arquivo gerado. Os sinais vêm do conf (marca, nome completo, tratamento), nunca de
 *   lista fixa; sobrenome isolado fica de fora porque contrato que dispara em falso é
 *   desligado. A varredura é do diretório, para pegar arquivo novo sem ninguém listá-lo.
 * - O template do agente só tem placeholders; o nome no template sobreviveria à troca.
 * - config/campanha.ts é a única porta para config/candidata.ts e resolve a flexão de
 *   gênero; cargo fora do mapa repete o nome cru do TSE em vez de inventar palavra.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CANDIDATA } from "../../src/config/candidata.ts";
import {
  CAMPANHA,
  cargoPorExtenso as cargoPorExtensoDireto,
} from "../../src/config/campanha.ts";
import { ESTADO } from "../../src/config/estado.ts";
import { casa, semMotivo, type Excecao } from "./excecoes.ts";

const FORA_DO_FRONTEND: readonly Excecao[] = [
  { arquivo: "src/data", motivo: "Snapshots gerados pelo ETL: trazem o nome da candidata como dado." },
  {
    arquivo: "src/config/candidata.ts",
    motivo: "Gerado pelo aplicador a partir do campanha.conf: é onde o nome da candidata mora.",
  },
];

const IMPORTAM_CANDIDATA: readonly Excecao[] = [
  { arquivo: "src/config/campanha.ts", motivo: "É a fachada: a única porta para config/candidata.ts." },
];

test("toda exceção das varreduras de candidatura tem motivo", () => {
  assert.deepEqual(semMotivo({ FORA_DO_FRONTEND, IMPORTAM_CANDIDATA }), []);
});

const ESTADO_NOME = ESTADO.nome;
const ESTADO_MUNICIPIOS = ESTADO.municipios;

function raiz(relativo: string): string {
  return fileURLToPath(new URL(`../../${relativo}`, import.meta.url));
}

function lerConf(): Map<string, string> {
  const texto = readFileSync(raiz("campanha.conf"), "utf-8");
  const valores = new Map<string, string>();
  for (const linha of texto.split("\n")) {
    const casada = linha.match(/^([A-Z_]+)="(.*)"\s*$/);
    if (casada) valores.set(casada[1], casada[2]);
  }
  return valores;
}

test("candidata.ts gerado concorda com o campanha.conf", () => {
  const conf = lerConf();
  assert.equal(CANDIDATA.nomeCompleto, conf.get("CANDIDATA_NOME_COMPLETO"));
  assert.equal(CANDIDATA.nomeAba, conf.get("CANDIDATA_MARCA"));
  assert.equal(CANDIDATA.partido, conf.get("CANDIDATA_PARTIDO"));
  assert.equal(CANDIDATA.genero, conf.get("CANDIDATA_GENERO"));
});

test("o gênero configurado é um dos dois que a interface sabe flexionar", () => {
  assert.ok(["F", "M"].includes(CANDIDATA.genero));
});

import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function fontesDoFrontend(): string[] {
  const resultado: string[] = [];
  const visitar = (dir: string) => {
    for (const nome of readdirSync(raiz(dir))) {
      const relativo = join(dir, nome);
      if (casa(FORA_DO_FRONTEND, relativo)) continue;
      const caminho = raiz(relativo);
      if (statSync(caminho).isDirectory()) visitar(relativo);
      else if (/\.(ts|tsx)$/.test(nome)) resultado.push(relativo);
    }
  };
  visitar("src");
  return resultado;
}

test("a interface só importa candidatura pelo alias fixo, nunca por nome", () => {
  const arquivos = fontesDoFrontend();
  for (const arquivo of arquivos) {
    const texto = readFileSync(raiz(arquivo), "utf-8");
    const importsDeCandidato = [
      ...texto.matchAll(/["']([^"']*candidato\/[^"']+\.json)["']/g),
    ].map((casada) => casada[1]);
    for (const caminho of importsDeCandidato) {
      assert.ok(
        caminho.endsWith("candidato/candidata-principal.json"),
        `${arquivo} importa "${caminho}" — candidatura só entra pelo alias ` +
          "fixo candidata-principal.json, materializado pelo aplicador.",
      );
    }
  }
});

test("nenhum nome próprio de candidatura sobrou em fonte nenhum do frontend", () => {
  const conf = lerConf();
  const sinais = [
    conf.get("CANDIDATA_MARCA"),
    conf.get("CANDIDATA_NOME_COMPLETO"),
    conf.get("CANDIDATA_NOME_TRATAMENTO"),
  ].filter((sinal): sinal is string => Boolean(sinal));

  const arquivos = fontesDoFrontend();
  for (const arquivo of arquivos) {
    const texto = readFileSync(raiz(arquivo), "utf-8");
    for (const proibido of sinais) {
      assert.ok(
        !texto.includes(proibido),
        `${arquivo} contém "${proibido}" em texto fixo — deveria vir de ` +
          "CANDIDATA (config/candidata.ts).",
      );
    }
  }
});


test("o template do agente não contém o nome — só placeholders", () => {
  const conf = lerConf();
  const template = readFileSync(raiz("shared/agent-tools.template.json"), "utf-8");
  assert.ok(template.includes("{{NOME_COMPLETO}}"));
  for (const chave of ["CANDIDATA_NOME_COMPLETO", "CANDIDATA_NOME_TRATAMENTO", "CANDIDATA_MARCA"]) {
    const sinal = conf.get(chave);
    if (sinal) assert.ok(!template.includes(sinal), `template contém "${sinal}"`);
  }
});

test("o contrato gerado do agente traz o nome do conf e nenhum placeholder", () => {
  const conf = lerConf();
  const gerado = readFileSync(raiz("shared/agent-tools.json"), "utf-8");
  assert.ok(gerado.includes(conf.get("CANDIDATA_NOME_COMPLETO") ?? "@"));
  assert.ok(!gerado.includes("{{"));
});

test("a fachada é o único ponto de entrada: ninguém importa candidata.ts direto", () => {
  for (const arquivo of fontesDoFrontend()) {
    if (casa(IMPORTAM_CANDIDATA, arquivo)) continue;
    const texto = readFileSync(raiz(arquivo), "utf-8");
    assert.ok(
      !texto.includes("config/candidata"),
      `${arquivo} importa config/candidata.ts direto — use config/campanha.ts.`,
    );
  }
});

test("a fachada flexiona cargo e resultado pelo gênero configurado", async () => {
  const { cargoPorExtenso, cargoCurto, resultadoPorExtenso, resultadoCurto, flexionar } =
    await import("../../src/config/campanha.ts");

  const feminino = CANDIDATA.genero === "F";

  assert.equal(cargoPorExtenso(6, "Deputado Federal"), feminino ? "Deputada Federal" : "Deputado Federal");
  assert.equal(cargoPorExtenso(11, "Prefeito"), feminino ? "Prefeita" : "Prefeito");
  assert.equal(cargoCurto(13, "Vereador"), feminino ? "Vereadora" : "Vereador");
  assert.equal(resultadoPorExtenso("ELEITO"), feminino ? "Eleita" : "Eleito");
  assert.equal(resultadoCurto("ELEITO POR QP"), feminino ? "Eleita QP" : "Eleito QP");
  assert.equal(flexionar("candidata", "candidato"), feminino ? "candidata" : "candidato");
});

test("cargo fora do mapa repete o nome cru do TSE em vez de inventar flexão", () => {
  assert.equal(cargoPorExtensoDireto(99, "Cargo Inédito"), "Cargo Inédito");
});

test("a fachada entrega os textos já montados, sem concatenação no componente", () => {
  assert.equal(CAMPANHA.candidatura, `${CANDIDATA.nomeCompleto} · ${CANDIDATA.partido}`);
  assert.equal(CAMPANHA.escopo, `${CANDIDATA.nomeCompleto} · ${ESTADO_NOME}`);
  assert.equal(CAMPANHA.marca, CANDIDATA.nomeAba);
  assert.equal(CAMPANHA.municipios, ESTADO_MUNICIPIOS);
});

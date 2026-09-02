import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CANDIDATA } from "../../src/config/candidata.ts";
import {
  CAMPANHA,
  cargoPorExtenso as cargoPorExtensoDireto,
  iniciaisDoNome,
} from "../../src/config/campanha.ts";
import { ESTADO } from "../../src/config/estado.ts";

const ESTADO_NOME = ESTADO.nome;
const ESTADO_MUNICIPIOS = ESTADO.municipios;

/**
 * O contrato coringa da candidatura, no mesmo espírito do teste que obriga
 * `estado.ts` e `estado.py` a concordarem: aqui quem precisa concordar são o
 * `campanha.conf` (editado à mão) e o `src/config/candidata.ts` (gerado pelo
 * aplicador). Uma divergência entre os dois significa que alguém editou o
 * gerado à mão ou editou o conf e esqueceu de aplicar — e nos dois casos a
 * interface exibe uma candidatura e o conf descreve outra, sem erro na tela.
 *
 * O segundo grupo trava a propriedade que faz o coringa funcionar: nenhum
 * arquivo da interface importa candidatura POR NOME. O único snapshot de
 * candidatura importável é o alias fixo `candidata-principal.json`, que o
 * aplicador materializa. Se um import nominal voltar a aparecer, trocar de
 * candidatura volta a ser um grep por nome próprio — exatamente o que este
 * contrato existe para impedir.
 */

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
import { extname, join } from "node:path";

/**
 * Todos os fontes do frontend, recursivo, EXCETO:
 * - src/data (snapshots, entre eles o gerado pelo aplicador);
 * - src/config/candidata.ts (gerado — contém o nome por design).
 * A varredura é do diretório, não de uma lista: um componente novo entra no
 * contrato no dia em que é criado, sem ninguém lembrar de listá-lo.
 */
function fontesDoFrontend(): string[] {
  const resultado: string[] = [];
  const visitar = (dir: string) => {
    for (const nome of readdirSync(raiz(dir))) {
      const relativo = join(dir, nome);
      if (relativo === "src/data" || relativo === "src/config/candidata.ts") continue;
      const caminho = raiz(relativo);
      if (statSync(caminho).isDirectory()) visitar(relativo);
      else if (/\.(ts|tsx)$/.test(nome)) resultado.push(relativo);
    }
  };
  visitar("src");
  return resultado;
}

test("a interface só importa candidatura pelo alias fixo, nunca por nome", () => {
  const arquivos = [
    ...fontesDoFrontend(),
    "scripts/diagnostico_oportunidades.ts",
  ];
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
  // O nome vem do CONF, não de uma lista fixa: o teste continua valendo
  // depois que a instalação trocar de candidatura. Varre TODO o src (menos
  // dados e o arquivo gerado) — texto de interface, comentário, o que for:
  // sobra de candidatura anterior é o defeito recorrente deste projeto, e
  // ele não quebra build nenhum sozinho.
  const conf = lerConf();
  // Sinais FORTES apenas: marca (caixa alta, colisão improvável), nome
  // completo e forma de tratamento. Sobrenome isolado ficou de fora de
  // propósito — sobrenomes podem ser palavras comuns ("Teste", "Silva"),
  // e um contrato que dispara em falso é um contrato que alguém desliga.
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
  // O nome no shared/agent-tools.json GERADO é correto; no TEMPLATE seria um
  // vazamento: sobreviveria à troca de candidatura e o aplicador escreveria
  // o nome antigo por cima do novo.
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

// ------------------------------------------- fachada única da campanha -----

test("a fachada é o único ponto de entrada: ninguém importa candidata.ts direto", () => {
  // config/candidata.ts é GERADO e cru; config/campanha.ts é a fachada que
  // resolve flexão. Um componente que importa o cru volta a decidir gênero
  // por conta própria — que foi como "Eleita" e "Deputada Federal" acabaram
  // gravados em mapa fixo dentro de utils/candidate.ts.
  for (const arquivo of fontesDoFrontend()) {
    if (arquivo === "src/config/campanha.ts") continue;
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
  // Repetir o dado é sempre melhor que gerar uma palavra que não existe.
  assert.equal(cargoPorExtensoDireto(99, "Cargo Inédito"), "Cargo Inédito");
});

test("a fachada entrega os textos já montados, sem concatenação no componente", () => {
  assert.equal(CAMPANHA.candidatura, `${CANDIDATA.nomeCompleto} · ${CANDIDATA.partido}`);
  assert.equal(CAMPANHA.escopo, `${CANDIDATA.nomeCompleto} · ${ESTADO_NOME}`);
  assert.equal(CAMPANHA.marca, CANDIDATA.nomeAba);
  assert.equal(CAMPANHA.municipios, ESTADO_MUNICIPIOS);
});


// ------------------------------------------- retrato e iniciais ------------

/**
 * A marca da candidatura é a FOTO quando a instalação tem uma
 * (`CANDIDATA_FOTO` no conf) e as INICIAIS quando não tem. O campo é opcional
 * por decisão, então as duas pontas são reais e as duas precisam de contrato:
 * as iniciais têm de continuar saindo do CONF, e não de uma string qualquer;
 * o retrato tem de continuar sendo um asset COPIADO para dentro do
 * repositório, e não um caminho do disco de quem aplicou.
 */

test("as iniciais saem do nome configurado, sem partículas", () => {
  assert.equal(iniciaisDoNome("Maria de Souza Lima"), "ML");
  assert.equal(iniciaisDoNome("joão da silva"), "JS");
  assert.equal(iniciaisDoNome("Ana"), "A");
  assert.equal(iniciaisDoNome("  Ana   Paula  Reis  "), "AR");
  // Nome vazio não vira letra inventada.
  assert.equal(iniciaisDoNome("   "), "");
  assert.equal(iniciaisDoNome("de da dos"), "");
});

test("a marca da candidatura desta instalação vem do conf", () => {
  const conf = lerConf();
  const nome = conf.get("CANDIDATA_NOME_COMPLETO") ?? "";
  assert.equal(CAMPANHA.iniciais, iniciaisDoNome(nome));
  assert.ok(CAMPANHA.iniciais.length > 0 && CAMPANHA.iniciais.length <= 2);
  assert.equal(CAMPANHA.partido, conf.get("CANDIDATA_PARTIDO"));
});

test("o retrato gerado aponta para src/assets/, nunca para o disco de quem aplicou", () => {
  // O caminho do conf descreve a máquina de quem rodou o aplicador; a imagem
  // do Docker não tem esse disco. O aplicador COPIA a foto para src/assets/ e
  // é dessa cópia que o módulo gerado importa. Um caminho absoluto vazando
  // para cá daria build verde e retrato quebrado só em produção.
  const conf = lerConf();
  const gerado = readFileSync(raiz("src/config/fotoDaCandidatura.ts"), "utf-8");
  const apontado = conf.get("CANDIDATA_FOTO")?.trim() ?? "";

  if (apontado === "") {
    assert.match(gerado, /FOTO_DA_CANDIDATURA: string \| null = null/);
    return;
  }

  const casada = gerado.match(/^import foto from "([^"]+)";$/m);
  assert.ok(casada, "com CANDIDATA_FOTO preenchido, o módulo tem de importar o asset");
  assert.equal(
    casada[1],
    `../assets/candidata-foto${extname(apontado).toLowerCase()}`,
    "o import é da cópia em src/assets/, com a extensão do arquivo de origem.",
  );
  assert.ok(
    statSync(raiz(`src/assets/candidata-foto${extname(apontado).toLowerCase()}`)).size > 0,
    "a cópia versionada do retrato precisa existir e não ser vazia.",
  );
});

test("nenhum caminho absoluto de máquina entra em fonte do frontend", () => {
  // O conf pode (e normalmente vai) apontar para fora do repositório. O que
  // não pode é esse caminho chegar ao src: lá dentro só existe o que o build
  // do container enxerga.
  const foraDoRepositorio = /["'](?:\/home\/|\/Users\/|[A-Z]:\\)[^"']*\.(?:jpe?g|png|webp|avif)["']/i;
  for (const arquivo of fontesDoFrontend()) {
    const texto = readFileSync(raiz(arquivo), "utf-8");
    assert.ok(
      !foraDoRepositorio.test(texto),
      `${arquivo} referencia uma imagem por caminho absoluto de máquina.`,
    );
  }
});

test("o rótulo da aba da candidatura é o papel flexionado, nunca o sobrenome", () => {
  // O sobrenome só diz quem é para quem já sabe, e obrigava cada instalação a
  // acertar o rótulo à mão. O papel é sempre o mesmo e sai do gênero do conf.
  const feminino = CANDIDATA.genero === "F";
  assert.equal(CAMPANHA.rotuloCandidatura, feminino ? "Candidata" : "Candidato");
  assert.equal(CAMPANHA.daCandidatura, feminino ? "da candidata" : "do candidato");
  assert.notEqual(CAMPANHA.rotuloCandidatura, CANDIDATA.rotuloAba);
});

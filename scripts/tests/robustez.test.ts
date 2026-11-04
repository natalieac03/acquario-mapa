/**
 * Robustez do frontend: ErrorBoundary em volta de todo Suspense, janelas lazy que
 * oferecem fechar quando falham, agente só via apiRequest, variáveis CSS definidas,
 * anel de foco para o teclado e CSS em módulo por janela.
 *
 * - O node do projeto não transforma JSX, então o que é componente é conferido
 *   pela estrutura do código-fonte.
 * - O anel de :focus-visible pode estar no próprio elemento ou na caixa que o
 *   contém (".caixa:has(input:focus-visible)"): basta a primeira classe casar.
 * - As janelas importam o módulo CSS pelo comum.ts da pasta, e o CSS global não
 *   pode voltar a guardar as regras que saíram para os módulos.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const fonte = (caminho: string) =>
  readFileSync(new URL(`../../${caminho}`, import.meta.url), "utf8");

test("todo <Suspense> do App está dentro de um ErrorBoundary", () => {
  const app = fonte("src/App.tsx");
  const suspenses = [...app.matchAll(/<Suspense\b/g)].map((match) => match.index ?? 0);
  assert.ok(suspenses.length >= 4, "esperava o mapa e as três janelas lazy");
  for (const posicao of suspenses) {
    const antes = app.slice(0, posicao);
    const abertos = (antes.match(/<ErrorBoundary\b/g) ?? []).length;
    const fechados = (antes.match(/<\/ErrorBoundary>/g) ?? []).length;
    assert.ok(abertos > fechados, `<Suspense> sem ErrorBoundary em volta (posição ${posicao})`);
  }
});

test("as janelas lazy oferecem fechar quando falham", () => {
  const app = fonte("src/App.tsx");
  for (const setter of ["setEstatisticasAbertas", "setEmendasAbertas", "setOportunidadesAbertas"]) {
    assert.match(app, new RegExp(`onFechar=\\{\\(\\) => ${setter}\\(false\\)\\}`), setter);
  }
});

test("o ErrorBoundary captura o erro e oferece recarregar", () => {
  const componente = fonte("src/components/ErrorBoundary.tsx");
  assert.match(componente, /static getDerivedStateFromError\(/);
  assert.match(componente, /componentDidCatch\(/);
  assert.match(componente, /window\.location\.reload\(\)/);
  assert.match(componente, />\s*Recarregar\s*</);
});

test("o agente fala com a API pelo apiRequest, nunca por rota fixa", () => {
  const hook = fonte("src/hooks/useDataAgent.ts");
  assert.doesNotMatch(hook, /\bfetch\(/);
  assert.doesNotMatch(hook, /["`]\/api\/v1/);
  assert.match(hook, /apiRequest<[^>]*>\(ROTA_STATUS/);
  assert.match(hook, /apiRequest<\{[\s\S]*?\}>\(ROTA_CHAT/);
});

function arquivos(pasta: string, extensoes: RegExp): string[] {
  const encontrados: string[] = [];
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) encontrados.push(...arquivos(caminho, extensoes));
    else if (extensoes.test(nome)) encontrados.push(caminho);
  }
  return encontrados;
}

test("toda variável CSS usada sem valor reserva está definida", () => {
  const raiz = new URL("../../src", import.meta.url).pathname;
  const usadas = new Set<string>();
  const definidas = new Set<string>();
  for (const caminho of arquivos(raiz, /\.(css|tsx?)$/)) {
    const texto = readFileSync(caminho, "utf8");
    for (const [, nome, reserva] of texto.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)) {
      if (!reserva) usadas.add(nome);
    }
    for (const [, nome] of texto.matchAll(/(--[\w-]+)\s*:/g)) definidas.add(nome);
    for (const [, nome] of texto.matchAll(/["'](--[\w-]+)["']\s*[,:]/g)) definidas.add(nome);
  }
  const faltando = [...usadas].filter((nome) => !definidas.has(nome)).sort();
  assert.deepEqual(faltando, [], `variáveis sem definição: ${faltando.join(", ")}`);
});

test("a cor da marca está definida no :root", () => {
  const css = fonte("src/styles/tokens.css");
  const raiz = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(raiz, /--marca-primaria:\s*#c1121f;/i);
});

test("CSS solto que ninguém importa não volta", () => {
  assert.equal(existsSync(new URL("../../src/opportunities-window.css", import.meta.url)), false);
});

test("todo outline removido tem um :focus-visible para o teclado", () => {
  const raiz = new URL("../../src", import.meta.url).pathname;
  const semAnel: string[] = [];
  for (const caminho of arquivos(raiz, /\.css$/)) {
    const texto = readFileSync(caminho, "utf8");
    const regras = [...texto.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, seletor, corpo]) => ({
      seletor: seletor.replace(/\/\*[\s\S]*?\*\//g, "").trim(),
      corpo,
    }));
    const focos = regras.filter((regra) => regra.seletor.includes(":focus-visible"));
    for (const regra of regras) {
      if (!/outline:\s*(0|none)\s*;/.test(regra.corpo) || regra.seletor.includes(":focus")) continue;
      const classe = regra.seletor.match(/\.[\w-]+/)?.[0];
      if (!classe || !focos.some((foco) => foco.seletor.includes(classe))) {
        semAnel.push(`${caminho.slice(raiz.length)}: ${regra.seletor}`);
      }
    }
  }
  assert.deepEqual(semAnel, []);
});

test("as janelas e o painel trazem o próprio CSS em módulo", () => {
  for (const [componente, modulo] of [
    ["src/components/stats/comum.ts", "./StatsWindow.module.css"],
    ["src/components/opportunities/comum.ts", "./OpportunitiesWindow.module.css"],
    ["src/components/emendas/comumDaJanela.ts", "./EmendasWindow.module.css"],
    ["src/components/MunicipalityPanel.tsx", "./MunicipalityPanel.module.css"],
  ]) {
    assert.match(fonte(componente), new RegExp(`import estilos from "${modulo.replace(/\./g, "\\.")}";`));
  }
  const global = fonte("src/index.css");
  for (const classe of [".stats-ranking__row", ".opportunity-item__lift", ".emendas-tabela", ".sidebar-tabs"]) {
    assert.ok(!global.includes(`${classe} `) && !global.includes(`${classe}{`), classe);
  }
});

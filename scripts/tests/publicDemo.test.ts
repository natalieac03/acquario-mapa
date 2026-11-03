/**
 * Protege a demonstração pública (VITE_PUBLIC_DEMO): só a string exata "true" liga o modo, e
 * nele somem as abas Cadastros, Anúncios e Redes e a camada de cadastros, os cadastros nunca
 * vêm da API (mesmo com VITE_REGISTRATIONS_MODE=api) e o agente não recebe base de cadastros.
 * - As listas ocultas são conferidas exatas: mudou lá, muda aqui, de propósito.
 * - A segunda metade lê os fontes (login, menu, painel, camada, agente, hook de cadastros) para
 *   travar a fiação: se alguém tirar a regra de um componente, quebra aqui. A troca de camada
 *   passa por camadaEfetiva, que cai na padrão quando a camada não é permitida.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ABAS_OCULTAS_NO_DEMO,
  CAMADAS_OCULTAS_NO_DEMO,
  PUBLIC_DEMO,
  abaPermitida,
  cadastrosParaAgente,
  camadaPermitida,
  lerPublicDemo,
  modoCadastros,
} from "../../src/config/publicDemo.ts";

const fonte = (caminho: string) =>
  readFileSync(new URL(`../../${caminho}`, import.meta.url), "utf8");

test("só a string exata 'true' liga a demonstração pública", () => {
  assert.equal(lerPublicDemo({ VITE_PUBLIC_DEMO: "true" }), true);
  for (const valor of ["false", "TRUE", "1", "yes", "", undefined, true]) {
    assert.equal(lerPublicDemo({ VITE_PUBLIC_DEMO: valor }), false, String(valor));
  }
  assert.equal(lerPublicDemo(undefined), false);
});

test("fora do vite (node), o modo fica desligado", () => {
  assert.equal(PUBLIC_DEMO, false);
});

test("abas ocultas no demo são exatamente Cadastros, Anúncios e Redes", () => {
  assert.deepEqual([...ABAS_OCULTAS_NO_DEMO].sort(), ["ads", "registrations", "social"]);
});

test("camada oculta no demo é exatamente a de cadastros", () => {
  assert.deepEqual([...CAMADAS_OCULTAS_NO_DEMO], ["registration"]);
});

test("no demo, aba oculta não abre; fora dele, tudo abre", () => {
  for (const aba of ABAS_OCULTAS_NO_DEMO) {
    assert.equal(abaPermitida(aba, true), false, aba);
    assert.equal(abaPermitida(aba, false), true, aba);
  }
  for (const aba of ["overview", "elections", "spectrum", "emendas", "polling"] as const) {
    assert.equal(abaPermitida(aba, true), true, aba);
  }
});

test("no demo, a camada de cadastros não abre; as de dado oficial abrem", () => {
  assert.equal(camadaPermitida("registration", true), false);
  assert.equal(camadaPermitida("registration", false), true);
  for (const camada of ["analysis", "election", "spectrum", "emendas", "polling"] as const) {
    assert.equal(camadaPermitida(camada, true), true, camada);
  }
});

test("no demo, cadastros nunca vêm da API, mesmo com VITE_REGISTRATIONS_MODE=api", () => {
  assert.equal(
    modoCadastros({ VITE_PUBLIC_DEMO: "true", VITE_REGISTRATIONS_MODE: "api" }),
    "synthetic-demo",
  );
  assert.equal(modoCadastros({ VITE_REGISTRATIONS_MODE: "api" }), "api");
  assert.equal(modoCadastros({ VITE_REGISTRATIONS_MODE: "demo" }), "synthetic-demo");
  assert.equal(modoCadastros(undefined), "synthetic-demo");
});

test("no demo, o agente não recebe base de cadastros", () => {
  const base = { records: [1, 2, 3] };
  assert.equal(cadastrosParaAgente(base, true), null);
  assert.equal(cadastrosParaAgente(base, false), base);
});

test("AuthProvider desliga o login no demo (nada de tela de login falhando)", () => {
  const texto = fonte("src/auth/AuthProvider.tsx");
  assert.match(texto, /!PUBLIC_DEMO && import\.meta\.env\.VITE_AUTH_REQUIRED === "true"/);
});

test("UserMenu some no demo e o cabeçalho mostra o aviso", () => {
  assert.match(fonte("src/components/auth/UserMenu.tsx"), /if \(PUBLIC_DEMO\) return null;/);
  const app = fonte("src/App.tsx");
  assert.match(app, /PUBLIC_DEMO && \(/);
  assert.match(app, /className="public-demo-badge"/);
});

test("o painel filtra as abas e barra a troca para aba oculta", () => {
  const painel =
    fonte("src/components/painelLateral/abas.ts") + fonte("src/components/painelLateral/useNavegacaoDoPainel.ts");
  assert.match(painel, /todasAsAbas\.filter\(\(tab\) => abaPermitida\(tab\.id, PUBLIC_DEMO\)\)/);
  assert.match(
    painel,
    /const activeTab: SidebarTab = abaPermitida\(abaPedida, PUBLIC_DEMO\)\s*\? abaPedida\s*: "overview";/,
  );
  assert.match(painel, /if \(!abaPermitida\(tab, PUBLIC_DEMO\)\) return;/);
});

test("a camada de cadastros é barrada e o agente recebe cadastros nulos", () => {
  const provedores = fonte("src/components/mapa/Provedores.tsx");
  assert.match(provedores, /permitida: \(pedida\) => camadaPermitida\(pedida, PUBLIC_DEMO\)/);
  assert.match(fonte("src/components/mapa/contextos.ts"), /if \(!regras\.permitida\(pedida\)\) return "analysis";/);
  const agente = fonte("src/components/mapa/useDadosDoAgente.ts");
  assert.match(agente, /cadastros: cadastrosParaAgente\(\{/);
  assert.match(agente, /\}, PUBLIC_DEMO\),/);
});

test("o hook de cadastros decide o modo por modoCadastros", () => {
  assert.match(
    fonte("src/hooks/useCampaignRegistrations.ts"),
    /const configuredMode: RegistrationDataMode = modoCadastros\(import\.meta\.env\);/,
  );
});

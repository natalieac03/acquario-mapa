/**
 * VITE_PUBLIC_DEMO=true: vitrine pública, sem login, só com dado oficial.
 *
 * - É o par do PUBLIC_DEMO da API, que é quem garante o fechamento (allowlist com
 *   403 em tudo que não é leitura pública ou o agente); aqui só se esconde o que
 *   apareceria e falharia: abas que dependem de login (Cadastros) ou não têm dado
 *   (Anúncios, Redes) e a camada de cadastros de apoiadores.
 * - Só a string exata "true" liga o modo. As regras são funções puras e o
 *   import.meta.env é lido de forma tolerante: os testes em node importam este
 *   arquivo e, lá, o modo fica desligado. EnvDemo tem índice aberto para aceitar
 *   o ImportMetaEnv do Vite sem conversão.
 * - No demo os cadastros NUNCA vêm da API (403): fica a base sintética local, sem
 *   rede, e o agente não recebe base nenhuma. Fora dele vale VITE_REGISTRATIONS_MODE.
 */
import type { RegistrationDataMode } from "../types/registrations";
import type { MapLayerId, SidebarTab } from "../types/workspace";

export const ABAS_OCULTAS_NO_DEMO: ReadonlySet<SidebarTab> = new Set<SidebarTab>([
  "registrations",
  "ads",
  "social",
]);

export const CAMADAS_OCULTAS_NO_DEMO: ReadonlySet<MapLayerId> = new Set<MapLayerId>([
  "registration",
]);

export const AVISO_DEMO = "Demonstração pública · dados oficiais";
export const AVISO_DEMO_DETALHE =
  "Versão de demonstração, aberta sem login. Mostra apenas dados públicos " +
  "oficiais (TSE, IBGE e Transferegov); cadastros e áreas restritas ficam de fora.";

type EnvDemo = {
  VITE_PUBLIC_DEMO?: unknown;
  VITE_REGISTRATIONS_MODE?: unknown;
  [chave: string]: unknown;
};

export function lerPublicDemo(env: EnvDemo | undefined): boolean {
  return env?.VITE_PUBLIC_DEMO === "true";
}

export function abaPermitida(aba: SidebarTab, publicDemo: boolean): boolean {
  return !publicDemo || !ABAS_OCULTAS_NO_DEMO.has(aba);
}

export function camadaPermitida(camada: MapLayerId, publicDemo: boolean): boolean {
  return !publicDemo || !CAMADAS_OCULTAS_NO_DEMO.has(camada);
}

export function modoCadastros(env: EnvDemo | undefined): RegistrationDataMode {
  if (lerPublicDemo(env)) return "synthetic-demo";
  return env?.VITE_REGISTRATIONS_MODE === "api" ? "api" : "synthetic-demo";
}

export function cadastrosParaAgente<T>(base: T, publicDemo: boolean): T | null {
  return publicDemo ? null : base;
}

export const PUBLIC_DEMO: boolean = lerPublicDemo(
  (import.meta as { env?: EnvDemo }).env,
);

/**
 * Abas do painel carregadas sob demanda (React.lazy): cada uma vira um chunk próprio
 * e só desce quando é aberta, ou antes, em tempo ocioso, por `precarregarAbas`, para
 * a troca de aba não piscar o fallback.
 *
 * - O Resumo é a aba inicial: começa a descer junto com o painel.
 * - EmendasTab fica de fora: o mesmo módulo exporta a legenda que o mapa usa sempre,
 *   então ele já está no chunk principal e o lazy não separaria nada.
 */
import { lazy, type ComponentType } from "react";

function aba<P extends object>(importar: () => Promise<ComponentType<P>>) {
  let pendente: Promise<ComponentType<P>> | null = null;
  const carregar = () => (pendente ??= importar());
  const Componente = lazy(() => carregar().then((componente) => ({ default: componente })));
  return { Componente, carregar };
}

const overview = aba(() => import("./OverviewPanel").then((m) => m.OverviewPanel));
const analysis = aba(() => import("./AnalysisPanel").then((m) => m.AnalysisPanel));
const compare = aba(() => import("./ComparisonPanel").then((m) => m.ComparisonPanel));
const history = aba(() => import("./HistoryPanel").then((m) => m.HistoryPanel));
const selection = aba(() => import("./SelectionPanel").then((m) => m.SelectionPanel));
const elections = aba(() => import("./ElectionHistoryPanel").then((m) => m.ElectionHistoryPanel));
const registrations = aba(() => import("./CampaignRegistrationsPanel").then((m) => m.CampaignRegistrationsPanel));
const candidate = aba(() => import("./CandidatePanel").then((m) => m.CandidatePanel));
const ads = aba(() => import("./PaidMediaPanel").then((m) => m.PaidMediaPanel));
const social = aba(() => import("./SocialMediaPanel").then((m) => m.SocialMediaPanel));
const spectrum = aba(() => import("./SpectrumPanel").then((m) => m.SpectrumPanel));
const polling = aba(() => import("./PollingPlacesPanel").then((m) => m.PollingPlacesPanel));

export const OverviewPanel = overview.Componente;
export const AnalysisPanel = analysis.Componente;
export const ComparisonPanel = compare.Componente;
export const HistoryPanel = history.Componente;
export const SelectionPanel = selection.Componente;
export const ElectionHistoryPanel = elections.Componente;
export const CampaignRegistrationsPanel = registrations.Componente;
export const CandidatePanel = candidate.Componente;
export const PaidMediaPanel = ads.Componente;
export const SocialMediaPanel = social.Componente;
export const SpectrumPanel = spectrum.Componente;
export const PollingPlacesPanel = polling.Componente;

void overview.carregar();

const TODAS = [
  analysis,
  elections,
  candidate,
  registrations,
  spectrum,
  polling,
  selection,
  compare,
  history,
  ads,
  social,
];

export function precarregarAbas(): () => void {
  const carregarTodas = () => TODAS.forEach((item) => void item.carregar());
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(carregarTodas, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(carregarTodas, 1500);
  return () => window.clearTimeout(id);
}

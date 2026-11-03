/**
 * O que dizer sobre o município selecionado na aba atual, decidido num lugar só
 * para todas as abas (cada modelo indexa por código IBGE). Aba sem número para
 * o município declara a ausência em vez de mostrar zero: "sem dado nesta aba" e
 * "recebeu R$ 0" são afirmações diferentes. Abas sem grandeza municipal
 * (Resumo, Anúncios, Redes, Seleção, Comparar, Histórico) mostram só a
 * identidade e o botão de voltar.
 */
import type { AnalysisModel } from "../../types/analysis";
import type { ElectionModel } from "../../types/elections";
import type { RegistrationModel } from "../../types/registrations";
import type { SpectrumModel } from "../../types/spectrum";
import type { SidebarTab } from "../../types/workspace";
import type { DesastresLayerController } from "../../hooks/useDesastresLayer";
import type { EmendasLayerController } from "../../hooks/useEmendasLayer";
import { formatDesastresValue } from "../../utils/desastresLayer";
import { formatAnalysisMetricValue } from "../../utils/analysis/index.ts";
import { REGISTRATION_METRICS } from "../../utils/registrations/index.ts";
import { SPECTRUM_METRICS } from "../../utils/spectrum/index.ts";
import type { ContextoDoMunicipio } from "../panel/MunicipalityContextBar";

export type ModelosDoPainel = {
  analysisModel: AnalysisModel;
  electionModel: ElectionModel | null;
  emendas: EmendasLayerController["model"];
  desastres: Pick<DesastresLayerController, "metric" | "model">;
  registrationModel: RegistrationModel;
  spectrumModel: SpectrumModel;
};

type Leitor = (id: string, modelos: ModelosDoPainel) => ContextoDoMunicipio | null;

function buscar<T extends { municipality: { ibgeCode: string } }>(itens: readonly T[] | undefined, id: string) {
  return itens?.find((item) => item.municipality.ibgeCode === id);
}

const LEITORES: Partial<Record<SidebarTab, Leitor>> = {
  analysis: (id, { analysisModel }) => {
    const item = buscar(analysisModel.allItems, id);
    if (!item) return { rotulo: analysisModel.metric.label, valor: "—", ausente: "Sem dado para este município nesta métrica." };
    return {
      rotulo: analysisModel.metric.label,
      valor: formatAnalysisMetricValue(analysisModel.metric.id, item.value),
      posicao: item.rank,
      band: item.band,
    };
  },
  elections: (id, { electionModel }) => {
    if (!electionModel) return null;
    const item = buscar(electionModel.allItems, id);
    if (!item) return { rotulo: "Votos", valor: "—", ausente: "A candidatura não teve votos apurados aqui." };
    return {
      rotulo: `Votos · ${electionModel.contest.electionYear}`,
      valor: item.votes.toLocaleString("pt-BR"),
      posicao: item.rank,
      band: item.band,
    };
  },
  emendas: (id, { emendas }) => {
    const item = emendas.items.get(id);
    if (!item) return { rotulo: "Emendas", valor: "—", ausente: "Não recebeu emendas neste recorte." };
    return {
      rotulo: "Emendas recebidas",
      valor: new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(item.value),
      band: item.band,
      cor: emendas.paleta?.[item.band] ?? null,
    };
  },
  desastres: (id, { desastres }) => {
    const valor = desastres.model.valueFor(id);
    if (valor === null) return { rotulo: "Desastres", valor: "—", ausente: "Sem registros municipais S2ID neste recorte." };
    return {
      rotulo: "Desastres",
      valor: formatDesastresValue(desastres.metric, valor),
      band: desastres.model.items.get(id)?.band ?? null,
    };
  },
  registrations: (id, { registrationModel }) => {
    const item = buscar(registrationModel.allItems, id);
    if (!item) return { rotulo: "Cadastros", valor: "—", ausente: "Nenhum cadastro registrado aqui." };
    if (item.suppressed) {
      return {
        rotulo: "Cadastros",
        valor: "—",
        ausente: `Menos de ${registrationModel.privacyThreshold} cadastros: contagem oculta por privacidade.`,
      };
    }
    return {
      rotulo: REGISTRATION_METRICS.find((m) => m.id === registrationModel.metricId)?.label ?? "Cadastros",
      valor: item.value.toLocaleString("pt-BR"),
      posicao: item.rank,
      band: item.band,
    };
  },
  spectrum: (id, { spectrumModel }) => {
    const item = buscar(spectrumModel.allItems, id);
    if (!item) return { rotulo: "Espectro", valor: "—", ausente: "Sem apuração para este município." };
    return {
      rotulo: SPECTRUM_METRICS.find((m) => m.id === spectrumModel.metricId)?.label ?? "Espectro",
      valor: formatAnalysisMetricValue("electorate", item.value),
      posicao: item.rank,
      band: item.band,
    };
  },
};

export function contextoDoMunicipio(
  aba: SidebarTab,
  selectedId: string | null,
  modelos: ModelosDoPainel,
): ContextoDoMunicipio | null {
  if (!selectedId) return null;
  return LEITORES[aba]?.(selectedId, modelos) ?? null;
}

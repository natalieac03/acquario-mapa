/**
 * Conteúdo do painel lateral por aba. Resumo, Comparar e Análise ficam acima da
 * barra de contexto do município (identidade e o número dele na aba atual); as
 * demais, abaixo. Anúncios e Redes não pedem camada nem props: ainda sem fonte.
 */
import { LoaderCircle } from "lucide-react";
import { Suspense, useMemo, type ComponentType } from "react";
import type { SidebarTab } from "../../types/workspace";
import { useAnalise, useCadastros, useDesastres, useEleicao, useEmendas, useSelecao } from "../mapa/contextos";
import { MunicipalityContextBar } from "../panel/MunicipalityContextBar";
import { PaidMediaPanel, SocialMediaPanel } from "../panel/abas";
import {
  AbaAnalise,
  AbaCadastros,
  AbaCandidata,
  AbaDesastres,
  AbaEleicoes,
  AbaEmendas,
  AbaEspectro,
  AbaLocais,
} from "./AbasDasCamadas.tsx";
import { AbaComparar, AbaHistorico, AbaResumo, AbaSelecao } from "./AbasDoTerritorio.tsx";
import { contextoDoMunicipio } from "./contextoDoMunicipio.ts";
import { classe } from "./estilo.ts";
import type { NavegacaoDoPainel } from "./useNavegacaoDoPainel.ts";

type ConteudoDeAba = ComponentType<{ navegacao: NavegacaoDoPainel }>;

const ABAS_ACIMA_DA_BARRA: Partial<Record<SidebarTab, ConteudoDeAba>> = {
  overview: AbaResumo,
  compare: AbaComparar,
  analysis: AbaAnalise,
};

const ABAS_ABAIXO_DA_BARRA: Partial<Record<SidebarTab, ConteudoDeAba>> = {
  elections: AbaEleicoes,
  candidate: AbaCandidata,
  ads: PaidMediaPanel,
  social: SocialMediaPanel,
  registrations: AbaCadastros,
  emendas: AbaEmendas,
  desastres: AbaDesastres,
  spectrum: AbaEspectro,
  polling: AbaLocais,
  selection: AbaSelecao,
  history: AbaHistorico,
};

function BarraDoMunicipio({ aba }: { aba: SidebarTab }) {
  const { analysisModel, spectrumModel } = useAnalise();
  const { electionModel } = useEleicao();
  const { registrationModel } = useCadastros();
  const { model: emendas } = useEmendas();
  const { metric: metricaDesastres, model: modeloDesastres } = useDesastres();
  const { selected, clearMapSelection } = useSelecao();
  const selectedId = selected?.id ?? null;
  const contexto = useMemo(
    () =>
      contextoDoMunicipio(aba, selectedId, {
        analysisModel,
        electionModel,
        emendas,
        desastres: { metric: metricaDesastres, model: modeloDesastres },
        registrationModel,
        spectrumModel,
      }),
    [selectedId, aba, analysisModel, electionModel, emendas, metricaDesastres, modeloDesastres, registrationModel, spectrumModel],
  );
  if (!selected) return null;
  return <MunicipalityContextBar nome={selected.name} ibge={selected.id} contexto={contexto} onLimpar={clearMapSelection} />;
}

export function ConteudoDoPainel({ navegacao }: { navegacao: NavegacaoDoPainel }) {
  const Acima = ABAS_ACIMA_DA_BARRA[navegacao.abaVisivel];
  const Abaixo = ABAS_ABAIXO_DA_BARRA[navegacao.abaVisivel];
  return (
    <Suspense
      fallback={
        <div className={classe("map-message")} role="status" aria-live="polite">
          <LoaderCircle className={classe("spin")} size={18} />
          Carregando aba…
        </div>
      }
    >
      {Acima && <Acima navegacao={navegacao} />}
      <BarraDoMunicipio aba={navegacao.activeTab} />
      {Abaixo && <Abaixo navegacao={navegacao} />}
    </Suspense>
  );
}

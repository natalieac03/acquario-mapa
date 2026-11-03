/**
 * Corpo da janela Oportunidades: rail dos tipos (sempre visíveis, filtros no pé)
 * e o conteúdo da vista escolhida (tipo, gate ou metodologia).
 */
import { type OpportunityClassification, type OpportunityTypeId } from "../../utils/opportunityTypes.ts";
import { TIPOS_ORDENADOS, classe, type Vista } from "./comum.ts";
import type { AnaliseDeOportunidades } from "./analise.ts";
import { RailDosTipos } from "./corpo/RailDosTipos.tsx";
import { VerificacaoDoGate } from "./corpo/VerificacaoDoGate.tsx";
import { Metodologia } from "./corpo/Metodologia.tsx";
import { DetalheDoTipo } from "./corpo/DetalheDoTipo.tsx";

export type EstadoDaJanela = {
  vista: Vista;
  setVista: (vista: Vista) => void;
  similaridadeMinima: number;
  setSimilaridadeMinima: (valor: number) => void;
  somenteComAviso: boolean;
  setSomenteComAviso: (valor: boolean) => void;
  territorioExpandido: string | null;
  setTerritorioExpandido: (atualizar: string | null | ((atual: string | null) => string | null)) => void;
};

type PropsDoCorpo = { analise: AnaliseDeOportunidades; janela: EstadoDaJanela };

function useVisao({ analise, janela }: PropsDoCorpo) {
  const {
    vista,
    setVista,
    similaridadeMinima,
    setSimilaridadeMinima,
    somenteComAviso,
    setSomenteComAviso,
    territorioExpandido,
    setTerritorioExpandido,
  } = janela;
  const {
    atual,
    selecao,
    insumos,
    diagnostico,
    ancoras,
    classificacoes,
    grupos,
    similaridades,
    gate,
    matriz,
  } = analise;

  const filtrar = (lista: OpportunityClassification[]) =>
    lista.filter((item) => {
      const similaridade = similaridades.get(item.ibgeCode) ?? null;
      if (similaridadeMinima > 0) {
        if (similaridade === null || similaridade < similaridadeMinima)
          return false;
      }
      if (somenteComAviso && item.avisos.length === 0) return false;
      return true;
    });

  const contagens = new Map<OpportunityTypeId, number>(
    TIPOS_ORDENADOS.map((id) => [id, filtrar(grupos.get(id) ?? []).length]),
  );
  const maiorContagem = Math.max(1, ...contagens.values());
  const totalFiltrado = [...contagens.values()].reduce((a, b) => a + b, 0);
  const totalClassificado = classificacoes.filter(
    (c) => c.tipoPrincipal !== null,
  ).length;
  const filtrosAtivos = similaridadeMinima > 0 || somenteComAviso;

  const tipoAtivo = typeof vista === "object" ? vista.tipo : null;
  const detalhe = tipoAtivo ? filtrar(grupos.get(tipoAtivo) ?? []) : [];

  return { analise, janela, vista, setVista, similaridadeMinima, setSimilaridadeMinima, somenteComAviso, setSomenteComAviso, territorioExpandido, setTerritorioExpandido, atual, selecao, insumos, diagnostico, ancoras, classificacoes, grupos, similaridades, gate, matriz, filtrar, contagens, maiorContagem, totalFiltrado, totalClassificado, filtrosAtivos, tipoAtivo, detalhe };
}

export type VisaoDoCorpo = ReturnType<typeof useVisao>;

export function CorpoDasOportunidades(props: PropsDoCorpo) {
  const visao = useVisao(props);
  const { vista } = visao;

  return (
    <div className={classe("stats-window__body")}>
      <RailDosTipos visao={visao} />

      <div className={classe("stats-content")}>
        {vista === "gate" ? (
          <VerificacaoDoGate visao={visao} />
        ) : vista === "metodo" ? (
          <Metodologia visao={visao} />
        ) : (
          <DetalheDoTipo visao={visao} />
        )}
      </div>
    </div>
  );
}

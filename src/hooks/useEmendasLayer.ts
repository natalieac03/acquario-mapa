/**
 * Camada "Emendas": pinta os municípios pelo valor de emendas federais no recorte
 * geral, por partido OU por parlamentar (nunca os dois), como o backend oferece.
 * - QUEM SOMA É O WAREHOUSE: cada troca de recorte é requisição nova que devolve
 *   valores já somados pelas marts; o navegador só classifica em faixas.
 * - AUSÊNCIA NUNCA VIRA ZERO: município sem valor positivo no recorte fica fora do
 *   índice (cinza); na faixa baixa diria "recebeu pouco" em vez de "não recebeu".
 * - Faixas são quintis DO RECORTE ATUAL. Com partido escolhido, a rampa é a da
 *   legenda; geral e parlamentar ficam na neutra (a cor sugeriria autoria);
 *   desligar a última faixa religa todas.
 * - Detalhe do município selecionado é busca própria (`?ibge_code=`): o agregado
 *   estadual em memória é outro grão. Opções dos seletores, uma vez por janela
 *   (partidos mudam com o período), sem as categorias sem legenda e só autores
 *   individuais; falha deixa os seletores vazios e o modo geral de pé.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../auth/api";
import type { AnalysisBand } from "../types/analysis";
import {
  ALL_ANALYSIS_BANDS,
  calculateQuantileThresholds,
  getAnalysisBand,
} from "../utils/analysis/index.ts";
import { rampaDoPartido } from "../config/coresPartidos";
import {
  type EmendaParlamentar,
  type EmendaPartido,
  JANELAS,
  type JanelaId,
  SEM_LEGENDA,
  rotularPartido,
} from "./useEmendas";

export type EmendasModo = "geral" | "partido" | "parlamentar";

export type EmendasLayerState = {
  modo: EmendasModo;
  partido: string | null;
  parlamentar: string | null;
  janela: JanelaId;
  activeBands: AnalysisBand[];
};

export type EmendasLayerItem = {
  id: string;
  municipio: string;
  value: number;
  quantidade: number;
  band: AnalysisBand;
};

type RespostaMunicipios = {
  items: Array<{
    cod_municipio_ibge: string;
    municipio_proponente: string;
    quantidade_emendas: number;
    valor_emendas: number;
  }>;
  total: number;
};

const ESTADO_INICIAL: EmendasLayerState = {
  modo: "geral",
  partido: null,
  parlamentar: null,
  janela: "2018",
  activeBands: [...ALL_ANALYSIS_BANDS],
};

export type EmendasDetalheMunicipio = {
  ibge: string;
  total: number;
  quantidade: number;
  posicao: number | null;
  partidos: EmendaPartido[];
  parlamentares: EmendaParlamentar[];
};

type Linhas = RespostaMunicipios["items"];
type Recorte = Pick<EmendasLayerState, "modo" | "partido" | "parlamentar">;

function useDetalheDoMunicipio(enabled: boolean, municipioIbge: string | null, anoMin: number) {
  const [detalheMunicipio, setDetalheMunicipio] =
    useState<EmendasDetalheMunicipio | null>(null);
  useEffect(() => {
    if (!enabled || !municipioIbge) {
      setDetalheMunicipio(null);
      return;
    }
    const controle = new AbortController();
    void (async () => {
      try {
        const recorte = `ano_min=${anoMin}&ibge_code=${encodeURIComponent(municipioIbge)}`;
        const [partidosMunicipio, parlamentaresMunicipio] = await Promise.all([
          apiRequest<EmendaPartido[]>(`/transferegov/emendas/partidos?${recorte}`),
          apiRequest<{ items: EmendaParlamentar[] }>(
            `/transferegov/emendas/parlamentares?${recorte}&limit=50`,
          ),
        ]);
        if (controle.signal.aborted) return;
        const total = partidosMunicipio.reduce(
          (soma, item) => soma + Number(item.valor_emendas),
          0,
        );
        const quantidade = partidosMunicipio.reduce(
          (soma, item) => soma + Number(item.quantidade_emendas),
          0,
        );
        setDetalheMunicipio({
          ibge: municipioIbge,
          total,
          quantidade,
          posicao: null,
          partidos: partidosMunicipio,
          parlamentares: parlamentaresMunicipio.items,
        });
      } catch {
        if (!controle.signal.aborted) setDetalheMunicipio(null);
      }
    })();
    return () => controle.abort();
  }, [enabled, municipioIbge, anoMin]);
  return detalheMunicipio;
}

function useOpcoesDosSeletores(enabled: boolean, anoMin: number) {
  const [partidos, setPartidos] = useState<EmendaPartido[]>([]);
  const [parlamentares, setParlamentares] = useState<EmendaParlamentar[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const controle = new AbortController();
    void (async () => {
      try {
        const [listaPartidos, listaParlamentares] = await Promise.all([
          apiRequest<EmendaPartido[]>(`/transferegov/emendas/partidos?ano_min=${anoMin}`),
          apiRequest<{ items: EmendaParlamentar[] }>(
            `/transferegov/emendas/parlamentares?ano_min=${anoMin}&limit=200`,
          ),
        ]);
        if (controle.signal.aborted) return;
        setPartidos(listaPartidos.filter((item) => !SEM_LEGENDA.has(item.partido)));
        setParlamentares(
          listaParlamentares.items.filter(
            (item) => item.tipo_parlamentar === "INDIVIDUAL" && item.nome_parlamentar,
          ),
        );
      } catch {
      }
    })();
    return () => controle.abort();
  }, [enabled, anoMin]);
  return { partidos, parlamentares };
}

function filtroDoRecorte(state: Recorte) {
  if (state.modo === "partido" && state.partido) {
    return `&partido=${encodeURIComponent(state.partido)}`;
  }
  if (state.modo === "parlamentar" && state.parlamentar) {
    return `&parlamentar=${encodeURIComponent(state.parlamentar)}`;
  }
  return "";
}

function useMunicipiosDoRecorte(enabled: boolean, anoMin: number, state: EmendasLayerState) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [linhas, setLinhas] = useState<Linhas>([]);
  const { modo, partido, parlamentar } = state;
  useEffect(() => {
    if (!enabled) return;
    const controle = new AbortController();
    void (async () => {
      setCarregando(true);
      setErro(null);
      try {
        const filtro = filtroDoRecorte({ modo, partido, parlamentar });
        const resposta = await apiRequest<RespostaMunicipios>(
          `/transferegov/emendas/municipios?ano_min=${anoMin}&limit=500&sort_by=valor&order=desc${filtro}`,
        );
        if (controle.signal.aborted) return;
        setLinhas(resposta.items);
      } catch (causa) {
        if (controle.signal.aborted) return;
        setLinhas([]);
        setErro(
          causa instanceof Error ? causa.message : "Não foi possível carregar as emendas.",
        );
      } finally {
        if (!controle.signal.aborted) setCarregando(false);
      }
    })();
    return () => controle.abort();
  }, [enabled, anoMin, modo, partido, parlamentar]);
  return { carregando, erro, linhas };
}

function rotuloDoRecorte(state: Recorte) {
  if (state.modo === "partido" && state.partido) return `Emendas · ${rotularPartido(state.partido)}`;
  if (state.modo === "parlamentar" && state.parlamentar) return `Emendas · ${state.parlamentar}`;
  return "Emendas federais · todos os autores";
}

function modeloDaCamada(linhas: Linhas, state: Recorte) {
  const valores = linhas
    .map((item) => Number(item.valor_emendas))
    .filter((valor) => Number.isFinite(valor) && valor > 0);
  const thresholds = calculateQuantileThresholds(valores);
  const bandCounts: Record<AnalysisBand, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  const items = new Map<string, EmendasLayerItem>();
  let total = 0;
  for (const linha of linhas) {
    const valor = Number(linha.valor_emendas);
    if (!Number.isFinite(valor) || valor <= 0) continue;
    const band = getAnalysisBand(valor, thresholds);
    bandCounts[band] += 1;
    total += valor;
    items.set(linha.cod_municipio_ibge, {
      id: linha.cod_municipio_ibge,
      municipio: linha.municipio_proponente,
      value: valor,
      quantidade: Number(linha.quantidade_emendas),
      band,
    });
  }
  const paleta =
    state.modo === "partido" && state.partido && !SEM_LEGENDA.has(state.partido)
      ? rampaDoPartido(state.partido)
      : null;
  return {
    items,
    thresholds,
    bandCounts,
    total,
    rotulo: rotuloDoRecorte(state),
    municipios: items.size,
    paleta,
  };
}

function useAcoesDaCamada(setState: (atualizar: (atual: EmendasLayerState) => EmendasLayerState) => void) {
  const setModo = useCallback((modo: EmendasModo) => {
    setState((atual) => ({ ...atual, modo }));
  }, [setState]);
  const setPartido = useCallback((partido: string | null) => {
    setState((atual) => ({ ...atual, modo: "partido", partido }));
  }, [setState]);
  const setParlamentar = useCallback((parlamentar: string | null) => {
    setState((atual) => ({ ...atual, modo: "parlamentar", parlamentar }));
  }, [setState]);
  const setJanela = useCallback((janela: JanelaId) => {
    setState((atual) => ({ ...atual, janela }));
  }, [setState]);
  const toggleBand = useCallback((band: AnalysisBand) => {
    setState((atual) => {
      const ativa = atual.activeBands.includes(band);
      const proximas = ativa
        ? atual.activeBands.filter((item) => item !== band)
        : [...atual.activeBands, band];
      return {
        ...atual,
        activeBands: proximas.length === 0 ? [...ALL_ANALYSIS_BANDS] : proximas,
      };
    });
  }, [setState]);
  const showAllBands = useCallback(() => {
    setState((atual) => ({ ...atual, activeBands: [...ALL_ANALYSIS_BANDS] }));
  }, [setState]);
  return { setModo, setPartido, setParlamentar, setJanela, toggleBand, showAllBands };
}

export function useEmendasLayer(enabled: boolean, municipioIbge: string | null = null) {
  const [state, setState] = useState<EmendasLayerState>(ESTADO_INICIAL);
  const anoMin = JANELAS.find((item) => item.id === state.janela)?.anoMin ?? 2018;
  const detalheMunicipio = useDetalheDoMunicipio(enabled, municipioIbge, anoMin);
  const { partidos, parlamentares } = useOpcoesDosSeletores(enabled, anoMin);
  const { carregando, erro, linhas } = useMunicipiosDoRecorte(enabled, anoMin, state);
  const { modo, partido, parlamentar } = state;
  const model = useMemo(
    () => modeloDaCamada(linhas, { modo, partido, parlamentar }),
    [linhas, modo, partido, parlamentar],
  );
  const acoes = useAcoesDaCamada(setState);

  const detalhe = useMemo(() => {
    if (!detalheMunicipio) return null;
    const ordem = Array.from(model.items.keys());
    const indice = ordem.indexOf(detalheMunicipio.ibge);
    return { ...detalheMunicipio, posicao: indice >= 0 ? indice + 1 : null };
  }, [detalheMunicipio, model.items]);

  return {
    state,
    model,
    detalheMunicipio: detalhe,
    partidos,
    parlamentares,
    carregando,
    erro,
    anoMin,
    ...acoes,
  };
}

export type EmendasLayerController = ReturnType<typeof useEmendasLayer>;

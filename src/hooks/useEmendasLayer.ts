import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../auth/api";
import type { AnalysisBand } from "../types/analysis";
import {
  ALL_ANALYSIS_BANDS,
  calculateQuantileThresholds,
  getAnalysisBand,
} from "../utils/analysis";
import { rampaDoPartido } from "../config/coresPartidos";
import { CANDIDATA } from "../config/campanha";
import {
  type EmendaParlamentar,
  type EmendaPartido,
  JANELAS,
  type JanelaId,
  SEM_LEGENDA,
  rotularPartido,
} from "./useEmendas";

/**
 * Camada "Emendas" do mapa: pinta os 246 municípios pelo valor de emendas
 * federais destinadas no recorte escolhido.
 *
 * Três recortes, espelhando o que o backend oferece:
 *   geral       — todo o parlamento
 *   partido     — só as emendas atribuídas àquela legenda
 *   parlamentar — só as de um autor
 *
 * Duas regras herdadas do resto do mapa e que valem dobrado aqui:
 *
 * 1. QUEM SOMA É O WAREHOUSE. O hook não agrega nada: cada troca de recorte
 *    é uma requisição nova a /emendas/municipios, que devolve valores já
 *    somados pelas marts. O navegador só classifica em faixas.
 *
 * 2. AUSÊNCIA NUNCA VIRA ZERO. Município sem emenda NO RECORTE fica fora do
 *    índice → cinza no mapa. Pintá-lo na faixa mais baixa afirmaria "pouco
 *    destinado", quando a verdade é "nada destinado por este partido/autor"
 *    — e num recorte partidário essa diferença é exatamente a informação.
 *
 * As faixas são quintis DO RECORTE ATUAL, não do total geral: o mapa "só PT"
 * precisa discriminar entre municípios do recorte, e uma escala herdada do
 * geralzão achataria tudo na faixa de baixo.
 */

/**
 * O quarto modo, "candidatura", É o modo parlamentar com o autor fixado na
 * candidatura do campanha.conf (CANDIDATA.nomeCompleto — o backend slugifica
 * com a mesma regra do warehouse). Nenhuma consulta nova no mapa: muda só
 * QUEM escolhe o autor. O que o modo acrescenta é a execução: destinado vs
 * desembolsado pela União, absolutos, do endpoint de execução por autor.
 */
export type EmendasModo = "geral" | "partido" | "parlamentar" | "candidatura";

export type ExecucaoCandidatura = {
  valorDestinado: number;
  valorDesembolsadoUniao: number;
  /** Regra de rateio declarada pela API — a tela repete para o leitor. */
  criterioRateio: string;
};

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
  /** Nenhum convênio das propostas emendadas aqui tem desembolso (modo parlamentar). */
  semDesembolso: boolean;
};

/**
 * O que o recorte sabe de CADA município, mesmo quando o valor municipal é
 * zero — Três Palmeiras existe no recorte do autor com R$ 0 municipais e
 * R$ 716 mil supramunicipais, e sumir com ela do painel afirmaria "nada
 * aqui", que é falso. O mapa continua pintando só quem tem valor municipal
 * (`items`); painel e tooltip leem daqui.
 */
export type EmendasRegistroMunicipio = {
  id: string;
  municipio: string;
  /** Destinado AO município (a medida que o mapa pinta). */
  municipal: number;
  /** Destinado a entidades estaduais/regionais sediadas nele — fora da soma. */
  supraExcluido: number;
  /** Categoria cartográfica da linhagem de autoria (modo parlamentar). */
  categoria: string | null;
  semDesembolso: boolean;
};

type RespostaMunicipios = {
  items: Array<{
    cod_municipio_ibge: string;
    municipio_proponente: string;
    quantidade_emendas: number;
    valor_emendas: number | string;
    // Presentes só no modo parlamentar, que lê da linhagem de autoria.
    valor_destinado_municipal?: number | string;
    valor_supramunicipal_excluido?: number | string;
    categoria_cartografica?: string;
    sem_desembolso_registrado?: boolean;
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

export function useEmendasLayer(enabled: boolean, municipioIbge: string | null = null) {
  const [state, setState] = useState<EmendasLayerState>(ESTADO_INICIAL);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [linhas, setLinhas] = useState<RespostaMunicipios["items"]>([]);
  const [partidos, setPartidos] = useState<EmendaPartido[]>([]);
  const [parlamentares, setParlamentares] = useState<EmendaParlamentar[]>([]);

  const anoMin = JANELAS.find((item) => item.id === state.janela)?.anoMin ?? 2018;
  const [detalheMunicipio, setDetalheMunicipio] =
    useState<EmendasDetalheMunicipio | null>(null);

  /**
   * Detalhe do MUNICÍPIO selecionado: partidos e parlamentares daquele
   * recorte, direto do backend (`?ibge_code=`), que já sabia responder isso
   * — a aba é que nunca perguntava. Selecionar Uruaçu e abrir Emendas
   * mostrava o estado inteiro, como se a seleção não existisse.
   *
   * Busca própria, e não um filtro sobre o que já está na memória: o que a
   * aba tem em memória é o agregado estadual, e "quais partidos destinaram a
   * Uruaçu" não é derivável dele — é outro grão.
   */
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

  // Opções dos seletores: carregadas uma vez por janela, porque a lista de
  // partidos e autores muda com o período (um partido extinto some do
  // recorte recente). As categorias sem legenda ficam FORA do seletor de
  // partido — "pinte o mapa pelo NÃO IDENTIFICADO" não é um recorte que
  // alguém pede; elas continuam visíveis na janela de detalhes do ☰.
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
        // Seletores vazios não derrubam a camada: o modo geral segue de pé.
      }
    })();
    return () => controle.abort();
  }, [enabled, anoMin]);

  useEffect(() => {
    if (!enabled) return;
    const controle = new AbortController();
    void (async () => {
      setCarregando(true);
      setErro(null);
      try {
        const filtro =
          state.modo === "partido" && state.partido
            ? `&partido=${encodeURIComponent(state.partido)}`
            : state.modo === "parlamentar" && state.parlamentar
              ? `&parlamentar=${encodeURIComponent(state.parlamentar)}`
              : state.modo === "candidatura"
                ? `&parlamentar=${encodeURIComponent(CANDIDATA.nomeCompleto)}`
                : "";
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
  }, [enabled, anoMin, state.modo, state.partido, state.parlamentar]);

  /**
   * Execução da candidatura: destinado vs desembolsado pela União, absolutos
   * e rateados pelo backend (`criterio_rateio` diz como). Só o modo
   * candidatura pergunta — é o único recorte em que a tela mostra execução.
   * Ausência de resposta é null, nunca zero: R$ 0 com cara de dado afirmaria
   * um total que ninguém calculou.
   */
  const [execucao, setExecucao] = useState<ExecucaoCandidatura | null>(null);
  useEffect(() => {
    if (!enabled || state.modo !== "candidatura") {
      setExecucao(null);
      return;
    }
    const controle = new AbortController();
    void (async () => {
      try {
        const resposta = await apiRequest<{
          valor_destinado: number | string;
          valor_desembolsado_uniao: number | string;
          criterio_rateio: string;
        }>(
          `/transferegov/emendas/parlamentares/execucao?ano_min=${anoMin}&parlamentar=${encodeURIComponent(CANDIDATA.nomeCompleto)}`,
        );
        if (controle.signal.aborted) return;
        setExecucao({
          valorDestinado: Number(resposta.valor_destinado),
          valorDesembolsadoUniao: Number(resposta.valor_desembolsado_uniao),
          criterioRateio: resposta.criterio_rateio,
        });
      } catch {
        if (!controle.signal.aborted) setExecucao(null);
      }
    })();
    return () => controle.abort();
  }, [enabled, state.modo, anoMin]);

  const model = useMemo(() => {
    const valores = linhas
      .map((item) => Number(item.valor_emendas))
      .filter((valor) => Number.isFinite(valor) && valor > 0);
    const thresholds = calculateQuantileThresholds(valores);
    const bandCounts: Record<AnalysisBand, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
    const items = new Map<string, EmendasLayerItem>();
    const registros = new Map<string, EmendasRegistroMunicipio>();
    let total = 0;
    for (const linha of linhas) {
      const valor = Number(linha.valor_emendas);
      const supraExcluido = Number(linha.valor_supramunicipal_excluido ?? 0);
      const semDesembolso = linha.sem_desembolso_registrado === true;
      registros.set(linha.cod_municipio_ibge, {
        id: linha.cod_municipio_ibge,
        municipio: linha.municipio_proponente,
        municipal: Number.isFinite(valor) ? valor : 0,
        supraExcluido: Number.isFinite(supraExcluido) ? supraExcluido : 0,
        categoria: linha.categoria_cartografica ?? null,
        semDesembolso,
      });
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
        semDesembolso,
      });
    }
    const rotulo =
      state.modo === "partido" && state.partido
        ? `Emendas · ${rotularPartido(state.partido)}`
        : state.modo === "parlamentar" && state.parlamentar
          ? `Emendas · ${state.parlamentar}`
          : state.modo === "candidatura"
            ? `Emendas · ${CANDIDATA.nomeTratamento}`
            : "Emendas federais · todos os autores";
    // A paleta acompanha o recorte: escolhido um partido, o mapa inteiro
    // passa a falar na cor daquela legenda. Nos modos Geral e Por
    // parlamentar não existe uma legenda única a representar, então fica a
    // rampa neutra — pintar o "geral" com a cor de alguém seria sugerir uma
    // autoria que o recorte não tem.
    const paleta =
      state.modo === "partido" && state.partido && !SEM_LEGENDA.has(state.partido)
        ? rampaDoPartido(state.partido)
        : null;

    return {
      items,
      registros,
      thresholds,
      bandCounts,
      total,
      rotulo,
      municipios: items.size,
      paleta,
    };
  }, [linhas, state.modo, state.partido, state.parlamentar]);

  const setModo = useCallback((modo: EmendasModo) => {
    setState((atual) => ({ ...atual, modo }));
  }, []);
  const setPartido = useCallback((partido: string | null) => {
    setState((atual) => ({ ...atual, modo: "partido", partido }));
  }, []);
  const setParlamentar = useCallback((parlamentar: string | null) => {
    setState((atual) => ({ ...atual, modo: "parlamentar", parlamentar }));
  }, []);
  const setJanela = useCallback((janela: JanelaId) => {
    setState((atual) => ({ ...atual, janela }));
  }, []);
  const toggleBand = useCallback((band: AnalysisBand) => {
    setState((atual) => {
      const ativa = atual.activeBands.includes(band);
      const proximas = ativa
        ? atual.activeBands.filter((item) => item !== band)
        : [...atual.activeBands, band];
      // Desligar a última faixa apagaria o mapa inteiro sem caminho óbvio de
      // volta; o clique final religa todas, como nas outras camadas.
      return {
        ...atual,
        activeBands: proximas.length === 0 ? [...ALL_ANALYSIS_BANDS] : proximas,
      };
    });
  }, []);
  const showAllBands = useCallback(() => {
    setState((atual) => ({ ...atual, activeBands: [...ALL_ANALYSIS_BANDS] }));
  }, []);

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
    execucao,
    carregando,
    erro,
    anoMin,
    setModo,
    setPartido,
    setParlamentar,
    setJanela,
    toggleBand,
    showAllBands,
  };
}

export type EmendasLayerController = ReturnType<typeof useEmendasLayer>;

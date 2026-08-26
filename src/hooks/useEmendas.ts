import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../auth/api";

/**
 * Emendas parlamentares federais destinadas ao estado.
 *
 * Este hook NÃO calcula nada. Todos os totais vêm prontos das marts do
 * warehouse (`api.emendas_*`), que são materializadas e passam por gate a
 * cada build. É a mesma regra do agente de dados: quem soma é o motor, nunca
 * a tela — duas somas independentes divergem no dia em que uma das duas muda.
 */

export type EmendasResumo = {
  quantidade_emendas: number;
  municipios_alcancados: number;
  parlamentares_distintos: number;
  primeiro_ano: number | null;
  ultimo_ano: number | null;
  valor_total: number;
  /** Parcela com legenda identificada. */
  valor_com_partido: number;
  /** Bancada, comissão e relator geral: não pertencem a partido nenhum. */
  valor_sem_partido_atribuivel: number;
  /** Individuais sem correspondência confiável no cadastro do TSE. */
  valor_nao_identificado: number;
  /** Atribuído por casamento automático, ainda sem revisão humana. */
  valor_atribuido_sem_revisao: number;
};

export type EmendaMunicipio = {
  cod_municipio_ibge: string;
  municipio_proponente: string;
  quantidade_emendas: number;
  parlamentares_distintos: number;
  valor_emendas: number;
  valor_impositivas: number;
  primeiro_ano: number | null;
  ultimo_ano: number | null;
};

export type EmendaPartido = {
  partido: string;
  quantidade_emendas: number;
  valor_emendas: number;
  parlamentares_distintos?: number;
  municipios_alcancados?: number;
  percentual_do_total?: number;
};

export type EmendaParlamentar = {
  nome_parlamentar: string | null;
  tipo_parlamentar: string;
  partido: string;
  origem_do_partido: string;
  quantidade_emendas: number;
  valor_emendas: number;
};

type Pagina<T> = { items: T[]; total: number };

/** Categorias que existem de propósito e nunca devem ser filtradas fora. */
export const SEM_LEGENDA = new Set(["SEM PARTIDO ATRIBUIVEL", "NAO IDENTIFICADO"]);

export const ROTULO_CATEGORIA: Record<string, string> = {
  "SEM PARTIDO ATRIBUIVEL": "Sem partido atribuível",
  "NAO IDENTIFICADO": "Não identificado",
};

export function rotularPartido(partido: string) {
  return ROTULO_CATEGORIA[partido] ?? partido;
}

type Estado = {
  carregando: boolean;
  erro: string | null;
  resumo: EmendasResumo | null;
  municipios: EmendaMunicipio[];
  partidos: EmendaPartido[];
  parlamentares: EmendaParlamentar[];
};

const INICIAL: Estado = {
  carregando: true,
  erro: null,
  resumo: null,
  municipios: [],
  partidos: [],
  parlamentares: [],
};

/**
 * Janelas temporais oferecidas na aba.
 *
 * O warehouse guarda a série inteira desde 2010; o padrão da campanha é 2018
 * (as duas últimas legislaturas), que é também onde o dado do TSE que
 * alimenta a atribuição partidária tem melhor cobertura. Trocar de janela é
 * uma requisição nova — nada é recortado no navegador, porque quem soma
 * precisa ser sempre o mesmo motor.
 */
export const JANELAS = [
  { id: "2018", rotulo: "Desde 2018", anoMin: 2018 },
  { id: "2023", rotulo: "Legislatura atual", anoMin: 2023 },
  { id: "tudo", rotulo: "Série completa", anoMin: 2010 },
] as const;

export type JanelaId = (typeof JANELAS)[number]["id"];

/**
 * @param municipioIbge quando presente, partidos e parlamentares vêm do
 *   recorte municipal; o resumo e o ranking continuam estaduais, porque a
 *   tela mostra o município SEMPRE contra o total do estado.
 * @param anoMin piso do recorte temporal, repassado a TODAS as consultas —
 *   se uma delas ficasse de fora, o total do cabeçalho deixaria de fechar
 *   com a soma das barras logo abaixo.
 */
export function useEmendas(municipioIbge: string | null, anoMin: number) {
  const [estado, setEstado] = useState<Estado>(INICIAL);

  const carregar = useCallback(
    async (ibge: string | null, piso: number, sinal: AbortSignal) => {
    setEstado((atual) => ({ ...atual, carregando: true, erro: null }));
    try {
      const ano = `ano_min=${piso}`;
      const recorte = ibge ? `&ibge_code=${encodeURIComponent(ibge)}` : "";
      const [resumo, municipios, partidos, parlamentares] = await Promise.all([
        apiRequest<EmendasResumo>(`/transferegov/emendas/resumo?${ano}`),
        apiRequest<Pagina<EmendaMunicipio>>(
          `/transferegov/emendas/municipios?${ano}&limit=500&sort_by=valor&order=desc`,
        ),
        apiRequest<EmendaPartido[]>(`/transferegov/emendas/partidos?${ano}${recorte}`),
        apiRequest<Pagina<EmendaParlamentar>>(
          `/transferegov/emendas/parlamentares?${ano}${recorte}&limit=25`,
        ),
      ]);
      if (sinal.aborted) return;
      setEstado({
        carregando: false,
        erro: null,
        resumo,
        municipios: municipios.items,
        partidos,
        parlamentares: parlamentares.items,
      });
    } catch (erro) {
      if (sinal.aborted) return;
      setEstado({
        ...INICIAL,
        carregando: false,
        erro:
          erro instanceof Error
            ? erro.message
            : "Não foi possível carregar as emendas.",
      });
    }
  },
    [],
  );

  useEffect(() => {
    const controle = new AbortController();
    void carregar(municipioIbge, anoMin, controle.signal);
    return () => controle.abort();
  }, [carregar, municipioIbge, anoMin]);

  return estado;
}

/**
 * Emendas parlamentares federais destinadas ao estado, lidas da API.
 *
 * - O hook NÃO calcula nada: os totais vêm prontos das marts materializadas do
 *   warehouse (`api.emendas_*`, com gate a cada build). Quem soma é o motor, nunca
 *   a tela; trocar de janela é requisição nova, nada é recortado no navegador.
 * - O resumo separa valor com partido, sem partido atribuível (bancada, comissão,
 *   relator geral), não identificado (individual sem par confiável no TSE) e
 *   atribuído por casamento automático ainda sem revisão. SEM_LEGENDA são
 *   categorias que existem de propósito e nunca são filtradas fora.
 * - Janela padrão 2018 (duas últimas legislaturas, melhor cobertura do TSE para a
 *   atribuição); o warehouse guarda desde 2010. anoMin vai a TODAS as consultas,
 *   senão o total do cabeçalho não fecha com as barras. Com municipioIbge, só
 *   partidos e parlamentares são municipais: o município é visto contra o estado.
 */
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../auth/api";

export type EmendasResumo = {
  quantidade_emendas: number;
  municipios_alcancados: number;
  parlamentares_distintos: number;
  primeiro_ano: number | null;
  ultimo_ano: number | null;
  valor_total: number;
  valor_com_partido: number;
  valor_sem_partido_atribuivel: number;
  valor_nao_identificado: number;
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

export const JANELAS = [
  { id: "2018", rotulo: "Desde 2018", anoMin: 2018 },
  { id: "2023", rotulo: "Legislatura atual", anoMin: 2023 },
  { id: "tudo", rotulo: "Série completa", anoMin: 2010 },
] as const;

export type JanelaId = (typeof JANELAS)[number]["id"];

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

import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../auth/api";
import {
  type FiltrosDisponiveis,
  type Ordenacao,
  type RecortePerfil,
  type RespostaAutoria,
  type RespostaComparacao,
  type RespostaConsolidado,
  type RespostaEvolucao,
  type RespostaMunicipios,
  type RespostaPropostas,
  type RespostaRanking,
  type ResumoParlamentar,
  montarQueryRecorte,
} from "../utils/emendasPerfil";

/**
 * Hooks da análise por parlamentar. Um hook genérico (`useRecurso`) e um
 * atalho por rota — todos passam o MESMO recorte pela mesma função
 * (`montarQueryRecorte`), então ranking, perfil e comparação não têm como
 * divergir de filtro.
 *
 * Nenhum número é calculado aqui. Quem soma é o warehouse.
 */

const BASE = "/emendas";
export const TAMANHO_DA_PAGINA_RANKING = 50;
export const TAMANHO_DA_PAGINA_PROPOSTAS = 25;

type Estado<T> = { dados: T | null; carregando: boolean; erro: string | null; status: number | null };

/** Busca `caminho` sempre que ele muda; `null` desliga o hook. */
export function useRecurso<T>(caminho: string | null): Estado<T> {
  const [estado, setEstado] = useState<Estado<T>>({
    dados: null,
    carregando: caminho !== null,
    erro: null,
    status: null,
  });
  useEffect(() => {
    if (caminho === null) {
      setEstado({ dados: null, carregando: false, erro: null, status: null });
      return;
    }
    const controle = new AbortController();
    setEstado((atual) => ({ ...atual, carregando: true, erro: null }));
    void (async () => {
      try {
        const resposta = await apiRequest<T>(caminho);
        if (controle.signal.aborted) return;
        setEstado({ dados: resposta, carregando: false, erro: null, status: 200 });
      } catch (erro) {
        if (controle.signal.aborted) return;
        const status =
          erro !== null && typeof erro === "object" && "status" in erro
            ? Number((erro as { status: number }).status)
            : null;
        setEstado({
          dados: null,
          carregando: false,
          erro: erro instanceof Error ? erro.message : "Não foi possível carregar.",
          status,
        });
      }
    })();
    return () => controle.abort();
  }, [caminho]);
  return estado;
}

export function useFiltrosParlamentares(recorte: RecortePerfil) {
  return useRecurso<FiltrosDisponiveis>(
    `${BASE}/parlamentares/filtros?${montarQueryRecorte(recorte)}`,
  );
}

export type ConsultaRanking = {
  q: string;
  partido: string | null;
  ordenar: Ordenacao;
  order: "asc" | "desc";
  pagina: number;
  limit?: number;
};

export function useRankingParlamentares(recorte: RecortePerfil, consulta: ConsultaRanking) {
  const limit = consulta.limit ?? TAMANHO_DA_PAGINA_RANKING;
  return useRecurso<RespostaRanking>(
    `${BASE}/parlamentares?${montarQueryRecorte(recorte, {
      q: consulta.q.trim() || null,
      partido: consulta.partido,
      ordenar: consulta.ordenar,
      order: consulta.order,
      offset: consulta.pagina * limit,
      limit,
    })}`,
  );
}

export function useResumoParlamentar(
  slug: string | null,
  recorte: RecortePerfil,
  ordenar: Ordenacao,
) {
  return useRecurso<ResumoParlamentar>(
    slug
      ? `${BASE}/parlamentares/${encodeURIComponent(slug)}/resumo?${montarQueryRecorte(recorte, { ordenar })}`
      : null,
  );
}

export function useMunicipiosParlamentar(slug: string | null, recorte: RecortePerfil) {
  return useRecurso<RespostaMunicipios>(
    slug
      ? `${BASE}/parlamentares/${encodeURIComponent(slug)}/municipios?${montarQueryRecorte(recorte)}`
      : null,
  );
}

export function useEvolucaoParlamentar(slug: string | null, recorte: RecortePerfil) {
  return useRecurso<RespostaEvolucao>(
    slug
      ? `${BASE}/parlamentares/${encodeURIComponent(slug)}/evolucao?${montarQueryRecorte(recorte)}`
      : null,
  );
}

export function useAutoriaParlamentar(slug: string | null, recorte: RecortePerfil) {
  return useRecurso<RespostaAutoria>(
    slug
      ? `${BASE}/parlamentares/${encodeURIComponent(slug)}/autoria?${montarQueryRecorte(recorte)}`
      : null,
  );
}

export type ConsultaPropostas = {
  q: string;
  ibgeCode: string | null;
  abrangencia: string | null;
  situacaoConvenio: string | null;
  desembolso: string | null;
  ordenar: string;
  order: "asc" | "desc";
  pagina: number;
};

export const CONSULTA_PROPOSTAS_VAZIA: ConsultaPropostas = {
  q: "",
  ibgeCode: null,
  abrangencia: null,
  situacaoConvenio: null,
  desembolso: null,
  ordenar: "valor",
  order: "desc",
  pagina: 0,
};

function caminhoDasPropostas(
  slug: string,
  recorte: RecortePerfil,
  consulta: ConsultaPropostas,
  offset: number,
  limit: number,
): string {
  return `${BASE}/parlamentares/${encodeURIComponent(slug)}/propostas?${montarQueryRecorte(
    recorte,
    {
      q: consulta.q.trim() || null,
      ibge_code: consulta.ibgeCode,
      abrangencia: consulta.abrangencia,
      situacao_convenio: consulta.situacaoConvenio,
      desembolso: consulta.desembolso,
      ordenar: consulta.ordenar,
      order: consulta.order,
      offset,
      limit,
    },
  )}`;
}

export function usePropostasParlamentar(
  slug: string | null,
  recorte: RecortePerfil,
  consulta: ConsultaPropostas,
) {
  return useRecurso<RespostaPropostas>(
    slug
      ? caminhoDasPropostas(
          slug,
          recorte,
          consulta,
          consulta.pagina * TAMANHO_DA_PAGINA_PROPOSTAS,
          TAMANHO_DA_PAGINA_PROPOSTAS,
        )
      : null,
  );
}

/** Baixa o resultado INTEIRO (até o teto declarado) para exportar. */
export function useExportacaoDePropostas() {
  const [exportando, setExportando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const baixar = useCallback(
    async (
      slug: string,
      recorte: RecortePerfil,
      consulta: ConsultaPropostas,
      total: number,
      teto: number,
    ): Promise<RespostaPropostas | null> => {
      if (total > teto) {
        setErro(
          `O recorte tem ${total} registros e a exportação vai até ${teto}. ` +
            "Restrinja os filtros antes de exportar.",
        );
        return null;
      }
      setExportando(true);
      setErro(null);
      try {
        return await apiRequest<RespostaPropostas>(
          caminhoDasPropostas(slug, recorte, consulta, 0, Math.max(1, Math.min(total, teto))),
        );
      } catch (erro) {
        setErro(erro instanceof Error ? erro.message : "Não foi possível exportar.");
        return null;
      } finally {
        setExportando(false);
      }
    },
    [],
  );
  return { baixar, exportando, erro };
}

/**
 * Totais de uma SELEÇÃO do ranking, num pedido só.
 *
 * Os slugs vão ordenados na URL de propósito: a seleção é um conjunto, e sem
 * a ordenação marcar A e depois B produziria uma URL diferente de marcar B e
 * depois A — mesma pergunta, duas requisições, dois estados de carregamento.
 *
 * Nada é somado no cliente. Deduplicar proposta e município exige saber QUAIS
 * propostas e QUAIS municípios cada um alcançou, e a tabela do ranking só
 * carrega contagens: somá-las contaria duas vezes o que os selecionados têm em
 * comum. Quem sabe é o warehouse.
 */
export function useConsolidadoParlamentares(
  slugs: readonly string[],
  recorte: RecortePerfil,
) {
  const chave = [...slugs].sort().join(",");
  return useRecurso<RespostaConsolidado>(
    chave
      ? `${BASE}/parlamentares/consolidado?${montarQueryRecorte(recorte, { slugs: chave })}`
      : null,
  );
}

export function useComparacaoParlamentares(
  a: string | null,
  b: string | null,
  recorte: RecortePerfil,
  ordenar: Ordenacao,
) {
  return useRecurso<RespostaComparacao>(
    a && b && a !== b
      ? `${BASE}/comparacao?${montarQueryRecorte(recorte, { a, b, ordenar })}`
      : null,
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../auth/api";
import {
  type DetalheEmenda,
  type FiltrosBusca,
  type RespostaBusca,
  type RespostaFacetas,
  montarQueryBusca,
} from "../utils/emendasBusca";
import type { Panorama } from "../utils/emendasPanorama";

/**
 * Busca de emendas no grão: uma linha por (emenda x proposta).
 *
 * Como o resto da aba, este hook NÃO calcula nada — quem procura, soma e
 * rateia é o warehouse. O que ele faz é o que a tela não pode fazer sozinha:
 * segurar o pedido enquanto o usuário digita, cancelar o anterior quando um
 * novo chega, e manter a página coerente com o filtro.
 *
 * A paginação é do SERVIDOR, não do navegador: recortar 18.706 linhas na tela
 * exigiria baixar 17,7 MB de JSON para mostrar 50 — e o total exibido
 * deixaria de vir da mesma consulta que trouxe as linhas, que é como um
 * ranking começa a discordar do próprio cabeçalho.
 */

export type OrdenacaoBusca = { sortBy: string; order: "asc" | "desc" };

/** Página da lista. 50 é o que cabe numa rolagem sem virar catálogo. */
export const TAMANHO_DA_PAGINA = 50;

type Estado = {
  carregando: boolean;
  erro: string | null;
  resposta: RespostaBusca | null;
};

const INICIAL: Estado = { carregando: false, erro: null, resposta: null };

/**
 * Espera o usuário parar de digitar antes de perguntar ao servidor. 350 ms é
 * o intervalo em que uma busca por texto livre (~200 ms no warehouse do RS)
 * ainda parece instantânea sem disparar uma consulta por tecla.
 */
const ESPERA_DIGITACAO = 350;

export function useBuscaEmendas(
  filtros: FiltrosBusca,
  ordenacao: OrdenacaoBusca,
  pagina: number,
) {
  const [estado, setEstado] = useState<Estado>(INICIAL);

  // A query serializada é a identidade da consulta: enquanto ela não muda,
  // não há o que pedir de novo. Comparar o objeto de filtros por referência
  // dispararia uma requisição a cada render do painel.
  const query = useMemo(
    () =>
      montarQueryBusca(filtros, {
        offset: pagina * TAMANHO_DA_PAGINA,
        limit: TAMANHO_DA_PAGINA,
        sortBy: ordenacao.sortBy,
        order: ordenacao.order,
      }),
    [filtros, ordenacao, pagina],
  );

  useEffect(() => {
    const controle = new AbortController();
    const temporizador = setTimeout(() => {
      setEstado((atual) => ({ ...atual, carregando: true, erro: null }));
      void (async () => {
        try {
          const resposta = await apiRequest<RespostaBusca>(
            `/transferegov/emendas/busca?${query}`,
          );
          if (controle.signal.aborted) return;
          setEstado({ carregando: false, erro: null, resposta });
        } catch (erro) {
          if (controle.signal.aborted) return;
          // Erro NÃO vira lista vazia: "não consegui perguntar" e "não há
          // emenda" são respostas diferentes, e a segunda no lugar da
          // primeira faria a tela afirmar uma ausência que ninguém apurou.
          setEstado({
            carregando: false,
            resposta: null,
            erro:
              erro instanceof Error
                ? erro.message
                : "Não foi possível buscar as emendas.",
          });
        }
      })();
    }, ESPERA_DIGITACAO);
    return () => {
      controle.abort();
      clearTimeout(temporizador);
    };
  }, [query]);

  return estado;
}

/**
 * Detalhe de UMA emenda, pela chave.
 *
 * Chave, e não número: o número se repete (1.428 números para 4.635 emendas
 * no RS), então quem chega aqui já escolheu na lista qual das candidatas quer.
 */
export function useDetalheEmenda(chave: string | null) {
  const [detalhe, setDetalhe] = useState<DetalheEmenda | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!chave) {
      setDetalhe(null);
      setErro(null);
      return;
    }
    const controle = new AbortController();
    setCarregando(true);
    setErro(null);
    void (async () => {
      try {
        const resposta = await apiRequest<DetalheEmenda>(
          `/transferegov/emendas/${encodeURIComponent(chave)}`,
        );
        if (controle.signal.aborted) return;
        setDetalhe(resposta);
      } catch (erro) {
        if (controle.signal.aborted) return;
        setDetalhe(null);
        setErro(
          erro instanceof Error
            ? erro.message
            : "Não foi possível abrir esta emenda.",
        );
      } finally {
        if (!controle.signal.aborted) setCarregando(false);
      }
    })();
    return () => controle.abort();
  }, [chave]);

  return { detalhe, carregando, erro };
}

/**
 * Baixa o resultado INTEIRO do filtro para exportar.
 *
 * Separado da listagem de propósito: a lista pagina de 50 em 50 e a
 * exportação pede tudo de uma vez, então são duas consultas com custos
 * diferentes. `teto` vem da resposta da busca (`teto_exportacao`) — quem
 * chama já conferiu que o total cabe, e esta função nunca corta em silêncio:
 * se o servidor devolver menos do que o total prometido, ela recusa.
 */
export function useExportacaoDaBusca() {
  const [exportando, setExportando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const emVoo = useRef(false);

  const baixar = useCallback(
    async (
      filtros: FiltrosBusca,
      ordenacao: OrdenacaoBusca,
      total: number,
      teto: number,
    ): Promise<RespostaBusca | null> => {
      if (emVoo.current) return null;
      emVoo.current = true;
      setExportando(true);
      setErro(null);
      try {
        const query = montarQueryBusca(filtros, {
          offset: 0,
          limit: Math.min(Math.max(total, 1), teto),
          sortBy: ordenacao.sortBy,
          order: ordenacao.order,
        });
        const resposta = await apiRequest<RespostaBusca>(
          `/transferegov/emendas/busca?${query}`,
        );
        if (resposta.items.length < resposta.total) {
          // Chegou menos do que o próprio servidor diz existir. Melhor não
          // entregar arquivo nenhum do que entregar um que parece completo.
          setErro(
            `O servidor devolveu ${resposta.items.length} de ${resposta.total} ` +
              "emendas. A exportação foi cancelada para não gerar um arquivo " +
              "incompleto sem aviso.",
          );
          return null;
        }
        return resposta;
      } catch (erro) {
        setErro(
          erro instanceof Error
            ? erro.message
            : "Não foi possível exportar as emendas.",
        );
        return null;
      } finally {
        emVoo.current = false;
        setExportando(false);
      }
    },
    [],
  );

  return { baixar, exportando, erro };
}


/**
 * Facetas: quantos resultados cada valor de cada eixo deixaria.
 *
 * Vai numa requisição PRÓPRIA, e não junto da busca, por dois motivos. Ela é
 * bem mais cara (uma passada por eixo) e não muda de página em página — pedi-la
 * junto faria cada clique em "Próxima" recontar dez eixos por nada. E ela não
 * depende da ordenação, que a lista muda o tempo todo.
 *
 * A mesma espera de digitação da busca, pela mesma razão: o painel de filtros
 * fica aberto enquanto se digita na caixa.
 */
export function useFacetasDeEmendas(filtros: FiltrosBusca, ativo: boolean) {
  const [facetas, setFacetas] = useState<RespostaFacetas | null>(null);
  const [carregando, setCarregando] = useState(false);

  // Sem paginação nem ordenação: a faceta é sobre o RECORTE, não sobre a
  // página. Incluí-las faria a consulta refazer a cada "Próxima".
  const query = useMemo(() => montarQueryBusca(filtros), [filtros]);

  useEffect(() => {
    if (!ativo) return;
    const controle = new AbortController();
    const temporizador = setTimeout(() => {
      setCarregando(true);
      void (async () => {
        try {
          const resposta = await apiRequest<RespostaFacetas>(
            `/transferegov/emendas/facetas?${query}`,
          );
          if (controle.signal.aborted) return;
          setFacetas(resposta);
        } catch {
          // Faceta é conveniência: sem ela os filtros continuam funcionando,
          // só perdem a contagem. Derrubar o painel inteiro por causa disso
          // tiraria a capacidade de filtrar junto com a de contar.
          if (!controle.signal.aborted) setFacetas(null);
        } finally {
          if (!controle.signal.aborted) setCarregando(false);
        }
      })();
    }, ESPERA_DIGITACAO);
    return () => {
      controle.abort();
      clearTimeout(temporizador);
    };
  }, [query, ativo]);

  return { facetas, carregando };
}

/**
 * Panorama de emendas de UMA candidatura.
 *
 * Uma requisição só, por decisão do backend: os números desta guia se conferem
 * uns contra os outros (o funil fecha com o total, os municípios fecham com o
 * funil), e requisições independentes divergiriam no dia em que uma delas
 * mudasse de janela sem as outras.
 *
 * Sem espera de digitação: aqui não há caixa de texto, só o seletor de
 * período — e um clique no período merece resposta imediata.
 */
export function usePanoramaDaCandidatura(parlamentar: string, anoMin: number) {
  const [panorama, setPanorama] = useState<Panorama | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const controle = new AbortController();
    setCarregando(true);
    setErro(null);
    void (async () => {
      try {
        const resposta = await apiRequest<Panorama>(
          `/transferegov/emendas/parlamentares/panorama?ano_min=${anoMin}` +
            `&parlamentar=${encodeURIComponent(parlamentar)}`,
        );
        if (controle.signal.aborted) return;
        setPanorama(resposta);
      } catch (erro) {
        if (controle.signal.aborted) return;
        // 404 é "não há emenda no período", que é diferente de falha — mas as
        // duas chegam como erro do apiRequest. A tela distingue pelo texto, e
        // em nenhum dos casos inventa zeros.
        setPanorama(null);
        setErro(
          erro instanceof Error
            ? erro.message
            : "Não foi possível carregar o panorama.",
        );
      } finally {
        if (!controle.signal.aborted) setCarregando(false);
      }
    })();
    return () => controle.abort();
  }, [parlamentar, anoMin]);

  return { panorama, carregando, erro };
}

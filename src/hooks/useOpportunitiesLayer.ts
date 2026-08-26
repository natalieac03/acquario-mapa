import { useCallback, useMemo, useState } from "react";
import {
  getOpportunityAnalysis,
  OPORTUNIDADES_PENDENTES,
} from "../utils/opportunityModel";
import {
  TIPOS,
  type OpportunityClassification,
  type OpportunityTypeId,
} from "../utils/opportunityTypes";

/**
 * Estado e modelo da CAMADA de oportunidades — o que o mapa pinta e a aba
 * lista.
 *
 * A conta pesada não mora aqui: mora em `utils/opportunityModel.ts`, com
 * cache de sessão. Este hook só filtra e indexa o resultado para os dois
 * consumidores (polígono e lista) lerem pelo mesmo caminho — a mesma
 * disciplina da camada de emendas, onde a aba nunca soma nada que o motor já
 * não tenha somado.
 *
 * O filtro é por TIPO, não por faixa: a camada é categórica. Desligar um tipo
 * apaga o foco dos municípios dele (ficam esmaecidos, não escondidos — some
 * o destaque, não o território).
 */

export type OpportunityItem = {
  ibgeCode: string;
  nome: string;
  tipoPrincipal: OpportunityTypeId;
  tipos: OpportunityTypeId[];
  motivo: string;
};

const TODOS_OS_TIPOS = Object.keys(TIPOS) as OpportunityTypeId[];

export function useOpportunitiesLayer(enabled: boolean) {
  const [tiposAtivos, setTiposAtivos] = useState<ReadonlySet<OpportunityTypeId>>(
    () => new Set(TODOS_OS_TIPOS),
  );

  const toggleTipo = useCallback((tipo: OpportunityTypeId) => {
    setTiposAtivos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(tipo)) {
        proximo.delete(tipo);
        // Desligar o último religa todos: um mapa com zero tipos ativos não
        // responde pergunta nenhuma, e o clique que o produziu quase sempre
        // queria "só este tipo" — que é o gesto de isolar, coberto abaixo.
        if (proximo.size === 0) return new Set(TODOS_OS_TIPOS);
      } else {
        proximo.add(tipo);
      }
      return proximo;
    });
  }, []);

  const isolarTipo = useCallback((tipo: OpportunityTypeId) => {
    setTiposAtivos((atual) =>
      atual.size === 1 && atual.has(tipo)
        ? new Set(TODOS_OS_TIPOS)
        : new Set([tipo]),
    );
  }, []);

  const model = useMemo(() => {
    if (!enabled) {
      return {
        disponivel: !OPORTUNIDADES_PENDENTES,
        items: new Map<string, OpportunityItem>(),
        contagens: new Map<OpportunityTypeId, number>(),
        classificados: 0,
        total: 0,
        analise: null,
      };
    }

    const analise = getOpportunityAnalysis();
    if (!analise) {
      return {
        disponivel: false,
        items: new Map<string, OpportunityItem>(),
        contagens: new Map<OpportunityTypeId, number>(),
        classificados: 0,
        total: 0,
        analise: null,
      };
    }

    const items = new Map<string, OpportunityItem>();
    const contagens = new Map<OpportunityTypeId, number>();
    for (const c of analise.classificacoes as OpportunityClassification[]) {
      if (!c.tipoPrincipal) continue;
      items.set(c.ibgeCode, {
        ibgeCode: c.ibgeCode,
        nome: c.nome,
        tipoPrincipal: c.tipoPrincipal,
        tipos: c.tipos,
        motivo: c.motivo,
      });
      contagens.set(
        c.tipoPrincipal,
        (contagens.get(c.tipoPrincipal) ?? 0) + 1,
      );
    }

    return {
      disponivel: true,
      items,
      contagens,
      classificados: items.size,
      total: analise.classificacoes.length,
      analise,
    };
  }, [enabled]);

  return {
    state: { tiposAtivos },
    toggleTipo,
    isolarTipo,
    model,
  };
}

export type OpportunitiesLayerController = ReturnType<
  typeof useOpportunitiesLayer
>;

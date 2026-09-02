import { useEffect, useMemo, useRef, useState } from "react";
import { CloudLightning, LoaderCircle, X } from "lucide-react";
import { apiRequest } from "../../auth/api";
import type { DesastresFilters, DesastresMetric } from "../../types/desastres";
import { DESASTRES_METRICS, type DesastresLayerController } from "../../hooks/useDesastresLayer";
import { ESTADO } from "../../config/campanha";
import { DesastresCards } from "./DesastresCards";
import { DesastresRanking } from "./DesastresRanking";
import { DesastresSerie } from "./DesastresSerie";
import { DesastresTipologias } from "./DesastresTipologias";
import { DesastresMunicipioDetail } from "./DesastresMunicipioDetail";
import { DesastresMethodology } from "./DesastresMethodology";

/**
 * Desastres em JANELA DE PÁGINA INTEIRA, no padrão de Emendas, Oportunidades e
 * Estatísticas — e na MESMA moldura (`.stats-window`), não numa nova.
 *
 * Era uma aba espremida na coluna de 360–440px do painel. Seis seletores, dois
 * deles repintando o mapa inteiro, quatro cartões de número, o detalhe do
 * município, três listas e a metodologia — tudo numa coluna estreita, onde o
 * ranking cabia em dez linhas e o valor do prejuízo brigava com a borda do
 * cartão. Não era uma aba densa: era uma tela grande dobrada até caber.
 *
 * O que a página inteira permite, e a coluna não permitia:
 * - métrica e série (o que o mapa PINTA) numa faixa própria, fixa abaixo do
 *   cabeçalho, separadas dos filtros que apenas estreitam o recorte;
 * - os quatro indicadores lado a lado, sem cortar valor;
 * - o ranking municipal INTEIRO, e não os dez primeiros.
 *
 * A entrada não mudou: é o mesmo item Desastres do menu ☰ e da fileira de abas
 * do painel. O controller também é o mesmo que pinta a camada do mapa — a
 * janela não tem estado de dados próprio, então o recorte escolhido aqui e a
 * legenda ancorada no mapa continuam sem ter como divergir.
 */

/**
 * Nomes de mês derivados do Intl — nunca uma lista escrita à mão.
 *
 * O seletor mostrava 1..12: "3" não é um mês para quem lê, é um número solto
 * ao lado de outro número solto (o ano). O dia 1 de cada mês de um ano
 * qualquer serve só de portador da data; o que se usa é o nome que o Intl
 * devolve, e ele acompanha o locale em vez de ficar preso a um idioma.
 */
const FORMATO_MES = new Intl.DateTimeFormat("pt-BR", { month: "long" });

const MESES = Array.from({ length: 12 }, (_, indice) => {
  const nome = FORMATO_MES.format(new Date(Date.UTC(2000, indice, 1)));
  return {
    numero: indice + 1,
    // pt-BR devolve "janeiro"; em rótulo de campo a inicial vai maiúscula.
    nome: nome.charAt(0).toUpperCase() + nome.slice(1),
  };
});

/**
 * Anos disponíveis, perguntados ao backend.
 *
 * A lista era fixa no JSX — três `<option>` escritos à mão. Toda carga nova
 * do S2ID que trouxesse um ano a mais ficaria invisível na tela, e o ano que
 * saísse da base continuaria oferecido, filtrando para o vazio. O
 * `/desastres/status` já publica `years` justamente para isso.
 *
 * Falha de rede não derruba o seletor: sem status, os anos saem da série que
 * o controller já carregou (ver `anosDisponiveis` abaixo).
 */
function useAnosPublicados(): number[] {
  const [anos, setAnos] = useState<number[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ years?: number[] }>("/desastres/status", {
      signal: controller.signal,
    })
      .then((resposta) => {
        if (!controller.signal.aborted) {
          setAnos((resposta.years ?? []).map(Number).filter(Number.isFinite));
        }
      })
      .catch(() => {
        // Produto indisponível ou sessão expirada: a série cobre a lacuna.
      });
    return () => controller.abort();
  }, []);

  return anos;
}

export function DesastresWindow({
  controller,
  onSelectMunicipality,
  onClose,
}: {
  controller: DesastresLayerController;
  onSelectMunicipality: (id: string) => void;
  onClose: () => void;
}) {
  const { filters } = controller;
  const update = (patch: Partial<DesastresFilters>) => controller.updateFilters(patch);

  const anosPublicados = useAnosPublicados();

  /*
    Três fontes, unidas: o status (a lista completa), a série do recorte atual
    e o ano que já está selecionado. O último é o que impede o estado
    irrepresentável — com um ano filtrado, a série devolve só ele, e sem essa
    união o seletor poderia ficar sem a opção que está em vigor.
  */
  const anosDisponiveis = useMemo(() => {
    const conjunto = new Set<number>(anosPublicados);
    for (const ponto of controller.serie) conjunto.add(ponto.ano);
    if (filters.ano !== null) conjunto.add(filters.ano);
    return [...conjunto].sort((a, b) => b - a);
  }, [anosPublicados, controller.serie, filters.ano]);

  const vazio =
    !controller.loading && !controller.error && controller.municipios.length === 0;

  /*
    Escape fecha e o foco entra no botão de fechar, como nas outras janelas do
    ☰. Uma janela de página inteira que só se fecha com o mouse prende quem
    navega pelo teclado — e a moldura já promete o comportamento ao usar
    `role="dialog"`.
  */
  const fecharRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    fecharRef.current?.focus();
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onClose();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onClose]);

  return (
    <div
      className="stats-window"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desastres-window-title"
      aria-busy={controller.loading}
    >
      <header className="stats-window__header">
        <div className="stats-window__title">
          <CloudLightning size={18} aria-hidden />
          <div>
            <h2 id="desastres-window-title">Desastres</h2>
            <span>Atlas S2ID · {ESTADO.nome}</span>
          </div>
        </div>
        <button
          type="button"
          className="stats-window__close"
          onClick={onClose}
          ref={fecharRef}
        >
          <X size={16} aria-hidden />
          <span>Fechar</span>
        </button>
      </header>

      {/*
        Métrica e Série primeiro, e FORA da área que rola: são as duas escolhas
        que repintam o mapa, e o mapa está atrás desta janela. Quem desce até o
        fim do ranking e quer trocar a métrica não deve ter de subir para
        alcançá-la. É a mesma ordem da janela de Emendas, onde o recorte (o que
        se pinta) vem antes do período (o que se estreita).
      */}
      <div className="desastres-pintura" role="group" aria-label="O que o mapa pinta">
        <span className="desastres-pintura__rotulo">O que o mapa pinta</span>
        <label>
          Métrica
          <select
            aria-label="Métrica"
            value={controller.metric}
            onChange={(evento) =>
              controller.setMetric(evento.target.value as DesastresMetric)
            }
          >
            {DESASTRES_METRICS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Série
          <select
            aria-label="Granularidade"
            value={controller.granularidade}
            onChange={(evento) =>
              controller.setGranularidade(evento.target.value as "ano" | "mes")
            }
          >
            <option value="ano">Anual</option>
            <option value="mes">Mensal</option>
          </select>
        </label>
      </div>

      <div className="desastres-conteudo">
        <section className="desastres-aba__secao">
          <h3 className="desastres-aba__secao-titulo">Filtros do recorte</h3>
          <div
            className="desastres-aba__controles"
            role="group"
            aria-label="Filtros do recorte"
          >
            <label>
              Ano
              <select
                aria-label="Ano"
                value={filters.ano ?? ""}
                onChange={(evento) =>
                  update({ ano: evento.target.value ? Number(evento.target.value) : null })
                }
              >
                <option value="">Todos</option>
                {anosDisponiveis.map((ano) => (
                  <option key={ano} value={ano}>
                    {ano}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Mês
              <select
                aria-label="Mês"
                value={filters.mes ?? ""}
                onChange={(evento) =>
                  update({ mes: evento.target.value ? Number(evento.target.value) : null })
                }
              >
                <option value="">Todos</option>
                {MESES.map((mes) => (
                  <option key={mes.numero} value={mes.numero}>
                    {mes.nome}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Status
              <select
                aria-label="Status"
                value={filters.status ?? ""}
                onChange={(evento) =>
                  update({
                    status: (evento.target.value || null) as DesastresFilters["status"],
                    is_reconhecido: null,
                  })
                }
              >
                <option value="">Todos</option>
                <option>Registro</option>
                <option>Reconhecido</option>
              </select>
            </label>

            <label>
              Natureza
              <select
                aria-label="Natureza"
                value={
                  filters.is_desastre_natural === null
                    ? ""
                    : String(filters.is_desastre_natural)
                }
                onChange={(evento) =>
                  update({
                    is_desastre_natural:
                      evento.target.value === "" ? null : evento.target.value === "true",
                  })
                }
              >
                <option value="">Todas</option>
                <option value="true">Naturais</option>
                <option value="false">Não naturais</option>
              </select>
            </label>
          </div>
        </section>

        {controller.loading && (
          <p className="desastres-aba__estado" role="status">
            <LoaderCircle className="spin" size={16} aria-hidden /> Carregando dados…
          </p>
        )}

        {controller.error && (
          <p className="desastres-aba__erro" role="alert">
            {controller.error}
          </p>
        )}

        {vazio && (
          <p className="desastres-aba__estado">Nenhum registro no recorte selecionado.</p>
        )}

        <DesastresCards resumo={controller.resumo} />

        {/*
          Duas colunas em tela larga: o município selecionado à esquerda e as
          listas do estado à direita. A ordem de LEITURA não mudou — quem
          clicou numa cidade e abriu esta janela quer a resposta daquela cidade
          primeiro —, mas em página inteira as duas cabem lado a lado, e uma
          coluna de 1400px com uma lista de dez itens no meio seria espaço
          gasto sem nada dizer.
        */}
        <div className="desastres-colunas">
          <div className="desastres-colunas__lado">
            <DesastresMunicipioDetail
              detail={controller.detail}
              loading={controller.detailLoading}
            />
            <DesastresSerie rows={controller.serie} />
            <DesastresTipologias rows={controller.tipologias} />
          </div>

          <div className="desastres-colunas__lado">
            <DesastresRanking
              rows={controller.municipios}
              onSelect={onSelectMunicipality}
            />
          </div>
        </div>

        <DesastresMethodology />
      </div>
    </div>
  );
}

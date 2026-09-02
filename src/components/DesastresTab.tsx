import { useEffect, useMemo, useState } from "react";
import { CloudLightning, LoaderCircle } from "lucide-react";
import { apiRequest } from "../auth/api";
import type { AnalysisBand } from "../types/analysis";
import type { DesastresFilters, DesastresMetric } from "../types/desastres";
import { DESASTRES_METRICS, type DesastresLayerController } from "../hooks/useDesastresLayer";
import { ELECTORATE_COLORS, MISSING_DATA_COLOR } from "../utils/electorate";
import { ESTADO } from "../config/campanha";
import { formatDesastresValue } from "../utils/desastresLayer";
import { DesastresCards } from "./desastres/DesastresCards";
import { DesastresRanking } from "./desastres/DesastresRanking";
import { DesastresSerie } from "./desastres/DesastresSerie";
import { DesastresTipologias } from "./desastres/DesastresTipologias";
import { DesastresMunicipioDetail } from "./desastres/DesastresMunicipioDetail";
import { DesastresMethodology } from "./desastres/DesastresMethodology";

/**
 * Controles da camada de desastres (aba do painel) e a legenda que flutua no
 * mapa. Vivem no mesmo arquivo pelo mesmo motivo que os de Emendas: os dois
 * leem o MESMO controller, então o recorte escolhido aqui e as faixas
 * mostradas lá não têm como divergir.
 *
 * Os seis controles não têm o mesmo peso, e a tela diz qual é qual: Métrica e
 * Série decidem O QUE o mapa pinta e vêm primeiro; Ano, Mês, Status e Natureza
 * só estreitam o recorte. Eram seis campos em fila única, todos iguais, e não
 * havia como saber, olhando, que dois deles repintam o mapa inteiro.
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

export function DesastresTab({
  controller,
  onSelectMunicipality,
}: {
  controller: DesastresLayerController;
  onSelectMunicipality: (id: string) => void;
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

  return (
    <div className="desastres-aba" aria-busy={controller.loading}>
      <header className="desastres-aba__cabecalho">
        <CloudLightning size={16} aria-hidden />
        <div>
          <strong>Desastres</strong>
          <span>Atlas S2ID · {ESTADO.nome}</span>
        </div>
      </header>

      {/*
        Métrica e Série primeiro, e em destaque: são as duas escolhas que
        repintam o mapa. É a mesma ordem da aba Emendas, onde o recorte
        (o que se pinta) vem antes do período (o que se estreita).
      */}
      <section className="desastres-aba__secao">
        <h3 className="desastres-aba__secao-titulo">O que o mapa pinta</h3>
        <div
          className="desastres-aba__controles desastres-aba__controles--pintura"
          role="group"
          aria-label="O que o mapa pinta"
        >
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
      </section>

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
        O município selecionado vem antes das listas estaduais, como em
        Emendas: quem clicou numa cidade e abriu esta aba quer a resposta
        DAQUELA cidade primeiro; o estado inteiro continua logo abaixo.
      */}
      <DesastresMunicipioDetail
        detail={controller.detail}
        loading={controller.detailLoading}
      />

      <DesastresRanking rows={controller.municipios} onSelect={onSelectMunicipality} />
      <DesastresSerie rows={controller.serie} />
      <DesastresTipologias rows={controller.tipologias} />
      <DesastresMethodology />
    </div>
  );
}

function bandLabel(thresholds: number[], band: AnalysisBand, metric: DesastresMetric) {
  const value = band === 0 ? thresholds[0] : band === 4 ? thresholds[3] : thresholds[band];
  return band === 4
    ? `Acima de ${formatDesastresValue(metric, value ?? 0)}`
    : `Até ${formatDesastresValue(metric, value ?? 0)}`;
}

/**
 * Legenda flutuante da camada.
 *
 * Classes próprias (`desastres-legenda*`) e não as de Emendas: a aparência é a
 * mesma de propósito, mas dois módulos que dividem a mesma classe viram um só
 * na hora de mudar — retocar a legenda de Emendas mexia nesta aqui, sem aviso.
 *
 * A faixa "Sem dados" continua fora do laço das cinco bandas e não é botão:
 * ela não filtra nada porque ausência não é faixa. Município sem registro é
 * ausência, e ausência não vira zero em lugar nenhum desta tela.
 */
export function DesastresLegend({ controller }: { controller: DesastresLayerController }) {
  return (
    <div className="desastres-legenda" aria-label="Faixas da camada de desastres">
      {([0, 1, 2, 3, 4] as AnalysisBand[]).map((band) => {
        const ativa = controller.activeBands.includes(band);
        return (
          <button
            key={band}
            type="button"
            className={
              ativa ? "desastres-legenda__faixa" : "desastres-legenda__faixa is-off"
            }
            aria-pressed={ativa}
            title="Clique para isolar ou ocultar a faixa"
            onClick={() => controller.toggleBand(band)}
          >
            <span
              className="desastres-legenda__cor"
              style={{ backgroundColor: ELECTORATE_COLORS[band] }}
              aria-hidden
            />
            <span>{bandLabel(controller.model.thresholds, band, controller.metric)}</span>
            <small>{controller.model.bandCounts[band]}</small>
          </button>
        );
      })}

      <div className="desastres-legenda__faixa desastres-legenda__faixa--ausente">
        <span
          className="desastres-legenda__cor"
          style={{ backgroundColor: MISSING_DATA_COLOR }}
          aria-hidden
        />
        <span>Sem dados</span>
        <small>{ESTADO.municipios - controller.model.items.size}</small>
      </div>
    </div>
  );
}

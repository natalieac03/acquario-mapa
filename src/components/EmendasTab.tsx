import { Landmark, LoaderCircle, Search } from "lucide-react";
import type { AnalysisBand } from "../types/analysis";
import { ALL_ANALYSIS_BANDS } from "../utils/analysis";
import { ELECTORATE_COLORS } from "../utils/electorate";
import { CINZA_SEM_LEGENDA, corDoPartido } from "../config/coresPartidos";
import { CAMPANHA, CANDIDATA, FLEXAO } from "../config/campanha";
import type { EmendasLayerController } from "../hooks/useEmendasLayer";
import type { EmendaPartido } from "../hooks/useEmendas";
import { JANELAS, SEM_LEGENDA, rotularPartido } from "../hooks/useEmendas";
import { RoscaComposicao } from "./emendas/RoscaComposicao";
import { pedirBuscarEmendas } from "../utils/uiBus";

/**
 * Controles da camada de emendas (aba do painel) e a legenda que flutua no
 * mapa. Vivem no mesmo arquivo porque compartilham o mesmo contrato: os dois
 * leem o MESMO controller, então recorte escolhido aqui e faixas mostradas lá
 * não têm como divergir.
 *
 * A janela de detalhes do menu ☰ continua sendo o lugar dos números finos
 * (cobertura partidária, tabela de parlamentares, categorias sem legenda);
 * esta aba só decide O QUE o mapa pinta.
 */

const MOEDA_COMPACTA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

// Destinado vs desembolsado sai por extenso: são OS números da candidatura,
// e "R$ 86,5 mi" não se confere contra planilha nenhuma.
const MOEDA_EXATA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function faixaRotulo(thresholds: number[], band: AnalysisBand) {
  if (band === 0) return `Até ${MOEDA_COMPACTA.format(thresholds[0] ?? 0)}`;
  if (band === 4) return `Acima de ${MOEDA_COMPACTA.format(thresholds[3] ?? 0)}`;
  return `${MOEDA_COMPACTA.format(thresholds[band - 1] ?? 0)} a ${MOEDA_COMPACTA.format(
    thresholds[band] ?? 0,
  )}`;
}

/**
 * Rosca de composição partidária, em SVG puro.
 *
 * Sem biblioteca de gráfico: são ~20 arcos, e trazer recharts para cá
 * engordaria o chunk da aba por nada. O buraco no meio existe para abrigar o
 * total — a leitura que a campanha faz primeiro é "quanto", e só depois
 * "de quem".
 *
 * As duas categorias sem legenda entram na rosca em cinza, com o resto. Um
 * gráfico de composição que mostrasse só os partidos somaria 50% e pareceria
 * 100% — mentira por omissão, e das caras.
 */
function RoscaPartidos({
  fatias,
  total,
  aoSelecionar,
}: {
  fatias: EmendaPartido[];
  total: number;
  aoSelecionar: (partido: string) => void;
}) {
  if (!total || fatias.length === 0) return null;

  const raio = 52;
  const espessura = 20;
  const circunferencia = 2 * Math.PI * raio;
  let acumulado = 0;

  return (
    <div className="emendas-rosca">
      <svg viewBox="0 0 140 140" role="img" aria-label="Composição por partido">
        <g transform="translate(70 70) rotate(-90)">
          {fatias.map((item) => {
            const fracao = Number(item.valor_emendas) / total;
            const traco = fracao * circunferencia;
            const deslocamento = -acumulado * circunferencia;
            acumulado += fracao;
            return (
              <circle
                key={item.partido}
                r={raio}
                fill="none"
                strokeWidth={espessura}
                stroke={
                  SEM_LEGENDA.has(item.partido)
                    ? CINZA_SEM_LEGENDA
                    : corDoPartido(item.partido)
                }
                strokeDasharray={`${traco} ${circunferencia - traco}`}
                strokeDashoffset={deslocamento}
                className="emendas-rosca__fatia"
                onClick={() =>
                  !SEM_LEGENDA.has(item.partido) && aoSelecionar(item.partido)
                }
              >
                <title>{`${rotularPartido(item.partido)}: ${MOEDA_COMPACTA.format(
                  Number(item.valor_emendas),
                )} (${(100 * fracao).toFixed(1)}%)`}</title>
              </circle>
            );
          })}
        </g>
        <text x="70" y="66" className="emendas-rosca__total">
          {MOEDA_COMPACTA.format(total)}
        </text>
        <text x="70" y="82" className="emendas-rosca__rotulo">
          no recorte
        </text>
      </svg>

      <ol className="emendas-rosca__legenda">
        {fatias.slice(0, 8).map((item) => (
          <li key={item.partido}>
            <button
              type="button"
              onClick={() =>
                !SEM_LEGENDA.has(item.partido) && aoSelecionar(item.partido)
              }
              disabled={SEM_LEGENDA.has(item.partido)}
            >
              <span
                className="emendas-rosca__marca"
                style={{
                  backgroundColor: SEM_LEGENDA.has(item.partido)
                    ? CINZA_SEM_LEGENDA
                    : corDoPartido(item.partido),
                }}
                aria-hidden
              />
              <span className="emendas-rosca__nome">
                {rotularPartido(item.partido)}
              </span>
              <span className="emendas-rosca__pct">
                {((100 * Number(item.valor_emendas)) / total).toFixed(1)}%
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function EmendasTab({
  controller,
  municipioNome,
  onSelectMunicipality,
  recorteFixo = false,
}: {
  controller: EmendasLayerController;
  municipioNome?: string | null;
  onSelectMunicipality: (id: string) => void;
  /**
   * Trava o recorte na guia da candidatura e esconde o seletor.
   *
   * É o que faz esta MESMA aba servir aos dois grupos do painel: em "Dados"
   * ela é o panorama do estado, com os quatro recortes à escolha; em
   * "Campanha" ela é o recorte pessoal, e oferecer ali um botão "Geral" seria
   * oferecer a saída para fora da própria aba.
   *
   * Quem manda no recorte é o controller, que é UM só — a prop não guarda
   * estado, só esconde um controle cujo valor a aba de destino já fixou.
   */
  recorteFixo?: boolean;
}) {
  const {
    state,
    model,
    partidos,
    parlamentares,
    execucao,
    carregando,
    erro,
    detalheMunicipio,
  } = controller;
  const ranking = Array.from(model.items.values()).slice(0, 30);

  return (
    <div className="emendas-aba">
      <header className="emendas-aba__cabecalho">
        <Landmark size={16} aria-hidden />
        <div>
          <strong>
            {recorteFixo ? `Emendas ${FLEXAO.dela}` : "Emendas no mapa"}
          </strong>
          <span>
            {recorteFixo
              ? `assinadas ${FLEXAO.pela} candidatura · município do proponente`
              : "federais · município do proponente"}
          </span>
        </div>
        {carregando && <LoaderCircle size={14} className="spin" aria-label="Carregando" />}
      </header>

      {/*
        O seletor de recorte só existe na aba de Dados. Na aba da campanha o
        recorte já é o da candidatura, e oferecer "Geral" ali seria oferecer a
        porta de saída da própria aba.
      */}
      {!recorteFixo && (
      <div className="emendas-aba__grupo" role="group" aria-label="Recorte">
        <button
          type="button"
          className={state.modo === "geral" ? "is-active" : ""}
          onClick={() => controller.setModo("geral")}
        >
          Geral
        </button>
        <button
          type="button"
          className={state.modo === "partido" ? "is-active" : ""}
          onClick={() => controller.setModo("partido")}
        >
          Por partido
        </button>
        <button
          type="button"
          className={state.modo === "parlamentar" ? "is-active" : ""}
          onClick={() => controller.setModo("parlamentar")}
        >
          Por parlamentar
        </button>
        {/*
          A quarta guia é o modo parlamentar com o autor fixado na candidatura
          do campanha.conf — por isso não tem seletor. O rótulo vem do conf
          (CANDIDATA.rotuloAba), nunca daqui: trocar de candidatura troca a
          guia sem tocar em código.
        */}
        <button
          type="button"
          className={state.modo === "candidatura" ? "is-active" : ""}
          onClick={() => controller.setModo("candidatura")}
        >
          {CAMPANHA.rotuloCandidatura}
        </button>
      </div>
      )}

      {state.modo === "partido" && (
        <label className="emendas-aba__seletor">
          Partido
          <select
            value={state.partido ?? ""}
            onChange={(evento) => controller.setPartido(evento.target.value || null)}
          >
            <option value="">Escolha um partido…</option>
            {partidos.map((item) => (
              <option key={item.partido} value={item.partido}>
                {item.partido} · {MOEDA_COMPACTA.format(Number(item.valor_emendas))}
              </option>
            ))}
          </select>
        </label>
      )}

      {state.modo === "parlamentar" && (
        <label className="emendas-aba__seletor">
          Parlamentar
          <select
            value={state.parlamentar ?? ""}
            onChange={(evento) => controller.setParlamentar(evento.target.value || null)}
          >
            <option value="">Escolha um parlamentar…</option>
            {parlamentares.map((item) => (
              <option key={item.nome_parlamentar} value={item.nome_parlamentar ?? ""}>
                {item.nome_parlamentar} ·{" "}
                {MOEDA_COMPACTA.format(Number(item.valor_emendas))}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="emendas-aba__grupo" role="group" aria-label="Período">
        {JANELAS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={state.janela === item.id ? "is-active" : ""}
            onClick={() => controller.setJanela(item.id)}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      {/*
        A aba pinta o mapa por AGREGADO; localizar uma emenda é outra
        pergunta, e ela mora na janela ☰, que tem largura para a tabela. O
        botão leva o recorte atual junto: quem está em "Por partido · PT"
        chega na busca já filtrada por PT, em vez de ter de refazer o filtro
        na mão — que é o trabalho que este botão existe para poupar.
      */}
      <button
        type="button"
        className="emendas-aba__buscar"
        onClick={() =>
          pedirBuscarEmendas({
            anoMin:
              JANELAS.find((item) => item.id === state.janela)?.anoMin ?? 2018,
            partido: state.modo === "partido" ? state.partido : null,
            parlamentar:
              state.modo === "parlamentar"
                ? state.parlamentar
                : state.modo === "candidatura"
                  ? CANDIDATA.nomeCompleto
                  : null,
          })
        }
      >
        <Search size={14} aria-hidden />
        Buscar emendas
        <small>
          {state.modo === "partido" && state.partido
            ? `no recorte ${state.partido}`
            : state.modo === "parlamentar" && state.parlamentar
              ? `nas emendas de ${state.parlamentar}`
              : state.modo === "candidatura"
                ? `nas emendas ${FLEXAO.dela}`
                : "no estado inteiro"}
        </small>
      </button>

      {erro && (
        <p className="emendas-aba__erro" role="alert">
          {erro}
        </p>
      )}

      {/*
        Execução da candidatura: dois absolutos, rotulados pelo que o dado
        sustenta. "Desembolsado pela União" é a saída do cofre federal —
        nunca "recebido" nem "aplicado". O desembolso vem rateado pelo
        backend na proporção das emendas assinadas de cada proposta; sem o
        rateio, convênio cofinanciado contaria inteiro para cada autor.
        Percentual por município fica de fora de propósito: essa regra de
        rateio no grão municipal ainda não foi decidida.
      */}
      {!erro && state.modo === "candidatura" && execucao && (
        <section className="emendas-aba__secao">
          <h4>Destinado vs desembolsado · {CANDIDATA.nomeTratamento}</h4>
          <p className="emendas-aba__municipio-total">
            <strong>{MOEDA_EXATA.format(execucao.valorDestinado)}</strong>
            <span>destinado em emendas assinadas {FLEXAO.dela}</span>
          </p>
          <p className="emendas-aba__municipio-total">
            <strong>{MOEDA_EXATA.format(execucao.valorDesembolsadoUniao)}</strong>
            <span>desembolsado pela União nos convênios correspondentes</span>
          </p>
          <p className="emendas-aba__resumo">
            Convênio com mais de um autor entra na proporção das emendas
            assinadas por {FLEXAO.ela} — o desembolso não é dupla-contado
            entre coautores.
          </p>
        </section>
      )}

      {/*
        O resumo e o ranking só existem quando existe DADO. Sob erro, mostrar
        "0 municípios · R$ 0" afirmaria um total que ninguém calculou — era
        exatamente isso que a tela fazia quando o warehouse estava
        desatualizado, e zero com cara de dado é pior que erro declarado.
      */}
      {!erro && !carregando && model.municipios > 0 && (
        <p className="emendas-aba__resumo">
          {model.municipios} municípios no recorte ·{" "}
          {MOEDA_COMPACTA.format(model.total)} no total. Municípios em cinza
          não tiveram emendas destinadas neste recorte — o que, num recorte
          partidário, é informação, não ausência de dado.
        </p>
      )}
      {!erro && !carregando && model.municipios === 0 && (
        <p className="emendas-aba__resumo">
          {state.modo === "partido" && !state.partido
            ? "Escolha um partido para pintar o mapa."
            : state.modo === "parlamentar" && !state.parlamentar
              ? "Escolha um parlamentar para pintar o mapa."
              : "Nenhum município teve emendas destinadas neste recorte."}
        </p>
      )}

      {/*
        Município selecionado manda na aba: quem clicou em Uruaçu e abriu
        Emendas quer as emendas DE URUAÇU — a resposta estadual aqui soava
        como se a seleção não existisse. O recorte municipal vem primeiro e
        com o máximo que o warehouse sabe dele: total, posição, composição
        por partido e quem destinou. O estado continua logo abaixo, com
        título dizendo que é estado, porque comparar os dois lado a lado é
        metade do valor.
      */}
      {!erro && detalheMunicipio && (
        <section className="emendas-aba__secao emendas-aba__municipio">
          <h4>{municipioNome ?? "Município selecionado"}</h4>
          <p className="emendas-aba__municipio-total">
            <strong>{MOEDA_COMPACTA.format(detalheMunicipio.total)}</strong>
            <span>
              {detalheMunicipio.quantidade} emendas
              {detalheMunicipio.posicao
                ? ` · ${detalheMunicipio.posicao}º do estado no recorte`
                : ""}
            </span>
          </p>
          {detalheMunicipio.partidos.length > 0 && (
            <RoscaComposicao
              colorirPorPartido
              fatias={detalheMunicipio.partidos.map((item) => ({
                chave: item.partido,
                rotulo: rotularPartido(item.partido),
                valor: Number(item.valor_emendas),
                neutra: SEM_LEGENDA.has(item.partido),
              }))}
              aoSelecionar={controller.setPartido}
            />
          )}
          {detalheMunicipio.parlamentares.length > 0 && (
            <ol className="emendas-aba__autores">
              {detalheMunicipio.parlamentares.slice(0, 8).map((item) => (
                <li key={`${item.nome_parlamentar}-${item.tipo_parlamentar}`}>
                  <span className="emendas-aba__autor-nome">
                    {item.nome_parlamentar ?? "Não informado"}
                  </span>
                  <span className="emendas-aba__autor-partido">
                    {rotularPartido(item.partido)}
                  </span>
                  <span className="emendas-aba__autor-valor">
                    {MOEDA_COMPACTA.format(Number(item.valor_emendas))}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {!erro && !carregando && partidos.length > 0 && (
        <section className="emendas-aba__secao">
          <h4>Composição por partido · estado</h4>
          <RoscaPartidos
            fatias={partidos}
            total={partidos.reduce(
              (soma, item) => soma + Number(item.valor_emendas),
              0,
            )}
            aoSelecionar={controller.setPartido}
          />
        </section>
      )}

      {!erro && !carregando && model.municipios > 0 && (
        <h4 className="emendas-aba__secao-titulo">
          Ranking · {model.municipios} municípios
        </h4>
      )}
      <ol className="emendas-aba__ranking">
        {ranking.map((item, indice) => (
          <li key={item.id}>
            <button type="button" onClick={() => onSelectMunicipality(item.id)}>
              <span className="emendas-aba__posicao">{indice + 1}</span>
              <span
                className="emendas-aba__cor"
                style={{
                  backgroundColor: (model.paleta ?? ELECTORATE_COLORS)[item.band],
                }}
                aria-hidden
              />
              <span className="emendas-aba__nome">{item.municipio}</span>
              {item.semDesembolso && (
                <span
                  className="emendas-aba__sem-desembolso"
                  title="Valor destinado sem desembolso registrado nesta carga"
                  aria-label="Valor destinado sem desembolso registrado nesta carga"
                />
              )}
              <span className="emendas-aba__valor">
                {MOEDA_COMPACTA.format(item.value)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function EmendasLegend({ controller }: { controller: EmendasLayerController }) {
  const { state, model } = controller;
  return (
    <div className="map-legend emendas-legenda">
      <strong className="emendas-legenda__titulo">{model.rotulo}</strong>
      <ul>
        {ALL_ANALYSIS_BANDS.map((band) => {
          const ativa = state.activeBands.includes(band);
          return (
            <li key={band}>
              <button
                type="button"
                className={ativa ? "" : "is-muted"}
                onClick={() => controller.toggleBand(band)}
                aria-pressed={ativa}
                title="Clique para isolar ou ocultar a faixa"
              >
                <span
                  className="emendas-legenda__cor"
                  style={{
                    backgroundColor: (model.paleta ?? ELECTORATE_COLORS)[band],
                  }}
                  aria-hidden
                />
                <span>{faixaRotulo(model.thresholds, band)}</span>
                <small>{model.bandCounts[band]}</small>
              </button>
            </li>
          );
        })}
      </ul>
      {state.activeBands.length < ALL_ANALYSIS_BANDS.length && (
        <button
          type="button"
          className="emendas-legenda__todas"
          onClick={controller.showAllBands}
        >
          Mostrar todas as faixas
        </button>
      )}
    </div>
  );
}

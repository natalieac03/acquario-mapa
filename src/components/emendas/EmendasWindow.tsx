import { Landmark, LoaderCircle, Search, TrendingUp, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../auth/api";
import { CANDIDATA, FLEXAO } from "../../config/campanha";
import type { FiltrosBusca } from "../../utils/emendasBusca";
import { BuscaEmendas } from "./BuscaEmendas";
import { GuiaCandidatura } from "./GuiaCandidatura";
import { PerfilParlamentar } from "./PerfilParlamentar";
import { RoscaComposicao } from "./RoscaComposicao";
import { SeletorParlamentar } from "./SeletorParlamentar";
import { useFiltrosParlamentares } from "../../hooks/useEmendasPerfil";
import {
  type Ordenacao,
  RECORTE_PADRAO,
  type RecortePerfil,
} from "../../utils/emendasPerfil";
import {
  type EmendaPartido,
  JANELAS,
  type JanelaId,
  SEM_LEGENDA,
  rotularPartido,
  useEmendas,
} from "../../hooks/useEmendas";

/**
 * Aba "Emendas": quanto o orçamento federal destinou ao estado, onde caiu e
 * por qual legenda.
 *
 * A regra editorial desta tela, e o motivo de metade do código estar aqui:
 * cerca de METADE do dinheiro não tem partido, e isso não é dado faltando.
 * Emenda de bancada pertence à bancada inteira; de comissão, à comissão; de
 * relator geral, a ninguém em particular. Um gráfico de partido que
 * escondesse essa fatia mostraria uma soma que não bate com o total do
 * estado, e num painel de campanha isso vira munição errada. Por isso as
 * duas categorias aparecem na lista, com rótulo em português, e o cabeçalho
 * declara a cobertura antes de qualquer número por legenda.
 */

const MOEDA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const NUMERO = new Intl.NumberFormat("pt-BR");

function moeda(valor: number | null | undefined) {
  // Ausência nunca vira zero: travessão, como no resto do painel.
  return valor === null || valor === undefined ? "—" : MOEDA.format(Number(valor));
}

function porcentagem(parte: number, total: number) {
  if (!total) return "—";
  return `${((100 * Number(parte)) / Number(total)).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  })}%`;
}

type Props = {
  onClose: () => void;
  /** Município selecionado no mapa, quando houver. */
  municipioIbge?: string | null;
  municipioNome?: string | null;
  /**
   * Quando a janela é aberta pelo botão "Buscar emendas" da aba, ela já nasce
   * na busca e com o recorte que estava na aba. Vindo do menu ☰, é `undefined`
   * e a janela abre no panorama, como sempre abriu.
   */
  buscaInicial?: Partial<FiltrosBusca>;
  /**
   * Rota `/emendas/parlamentar/{slug}`: o slug em foco e as transições. Vem
   * do App porque a URL é estado do documento, não da janela.
   */
  rota: {
    slug: string | null;
    abrirPerfil: (slug: string) => void;
    voltarAoRanking: () => void;
  };
  /** A janela nasce na análise por parlamentar (URL `/emendas...`). */
  abrirEmParlamentares?: boolean;
};

type ExecucaoDaCandidatura = {
  valorDestinado: number;
  valorDesembolsadoUniao: number;
};

export function EmendasWindow({
  onClose,
  municipioIbge = null,
  municipioNome,
  buscaInicial,
  rota,
  abrirEmParlamentares = false,
}: Props) {
  /**
   * Panorama e busca são MODOS, não seções empilhadas: a busca precisa da
   * largura inteira da janela para uma tabela de nove colunas, e empurrá-la
   * para o fim de uma página de roscas a esconderia justamente de quem abriu a
   * janela para procurar alguma coisa.
   */
  const [modo, setModo] = useState<
    "panorama" | "candidatura" | "busca" | "parlamentares"
  >(abrirEmParlamentares ? "parlamentares" : buscaInicial ? "busca" : "panorama");
  // Uma URL de perfil (colada, ou o botão "voltar" do navegador) leva ao
  // modo por parlamentar sem clique.
  useEffect(() => {
    if (rota.slug !== null) setModo("parlamentares");
  }, [rota.slug]);

  /**
   * O recorte da análise por parlamentar: período, UF, tipo de autoria e
   * métrica. UM estado, passado igual ao ranking, ao perfil e à comparação.
   * O piso inicial é o mesmo das outras guias (JANELAS); o resto vem vazio,
   * e as opções concretas chegam de `/emendas/parlamentares/filtros`.
   */
  const [recorte, setRecorte] = useState<RecortePerfil>({
    ...RECORTE_PADRAO,
    anoMin: JANELAS[0].anoMin,
  });
  const [ordenarRanking, setOrdenarRanking] = useState<Ordenacao>("valor");
  const filtrosParlamentares = useFiltrosParlamentares(recorte);
  /**
   * Recorte com que a busca deve nascer quando a guia da candidatura manda
   * para lá ("mostre-me essas 35 emendas paradas"). Fica no estado da janela,
   * e não em prop, porque o destino é um IRMÃO do componente que pede.
   */
  const [recorteDaGuia, setRecorteDaGuia] = useState<Partial<FiltrosBusca> | null>(
    null,
  );
  const [recorteMunicipal, setRecorteMunicipal] = useState(Boolean(municipioIbge));
  const [janela, setJanela] = useState<JanelaId>("2018");
  const ibge = recorteMunicipal ? municipioIbge : null;
  const anoMin = JANELAS.find((item) => item.id === janela)?.anoMin ?? 2018;
  const { carregando, erro, resumo, municipios, partidos, parlamentares } =
    useEmendas(ibge, anoMin);

  /**
   * Execução da candidatura, do mesmo endpoint que alimenta a guia dela no
   * painel do mapa — a guia continua lá; aqui é só a leitura de detalhe.
   * Sempre estadual (a janela ☰ não recorta execução por município — essa
   * regra de rateio no grão municipal ainda não foi decidida). Falha ou
   * ausência fica null e a seção some: R$ 0 com cara de dado afirmaria um
   * total que ninguém calculou.
   */
  const [execucaoCandidatura, setExecucaoCandidatura] =
    useState<ExecucaoDaCandidatura | null>(null);
  useEffect(() => {
    const controle = new AbortController();
    void (async () => {
      try {
        const resposta = await apiRequest<{
          valor_destinado: number | string;
          valor_desembolsado_uniao: number | string;
        }>(
          `/transferegov/emendas/parlamentares/execucao?ano_min=${anoMin}&parlamentar=${encodeURIComponent(CANDIDATA.nomeCompleto)}`,
        );
        if (controle.signal.aborted) return;
        setExecucaoCandidatura({
          valorDestinado: Number(resposta.valor_destinado),
          valorDesembolsadoUniao: Number(resposta.valor_desembolsado_uniao),
        });
      } catch {
        if (!controle.signal.aborted) setExecucaoCandidatura(null);
      }
    })();
    return () => controle.abort();
  }, [anoMin]);

  const totalDoRecorte = useMemo(
    () => partidos.reduce((soma, item) => soma + Number(item.valor_emendas), 0),
    [partidos],
  );

  const maiorValorMunicipio = municipios[0]?.valor_emendas ?? 0;

  // A espera é do PANORAMA, não da janela: quem abriu para procurar uma
  // emenda não tem por que esperar as roscas do estado carregarem.
  if (carregando && modo === "panorama") {
    return (
      <div className="stats-window stats-window--loading" role="status" aria-live="polite">
        <LoaderCircle className="spin" size={18} />
        Carregando emendas parlamentares…
      </div>
    );
  }

  return (
    <div className="stats-window" role="dialog" aria-label="Emendas parlamentares">
      <header className="stats-window__header">
        <div className="stats-window__title">
          <Landmark size={18} aria-hidden />
          <div>
            <strong>Emendas parlamentares</strong>
            <span>
              {resumo?.primeiro_ano && resumo?.ultimo_ano
                ? `Transferegov · ${resumo.primeiro_ano} a ${resumo.ultimo_ano}`
                : "Transferegov"}
            </span>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar">
          <X size={18} aria-hidden />
        </button>
      </header>

      <div className="emendas-modo" role="group" aria-label="Modo da janela">
        <button
          type="button"
          className={modo === "panorama" ? "is-active" : ""}
          aria-pressed={modo === "panorama"}
          onClick={() => setModo("panorama")}
        >
          Panorama
        </button>
        {/*
          A guia da candidatura vem ANTES da busca no seletor porque é a
          pergunta mais frequente de um mandato — "como estão as MINHAS
          emendas" —, e o rótulo sai do campanha.conf: trocar de candidatura
          troca a guia sem tocar em código.
        */}
        <button
          type="button"
          className={modo === "candidatura" ? "is-active" : ""}
          aria-pressed={modo === "candidatura"}
          onClick={() => setModo("candidatura")}
        >
          <TrendingUp size={14} aria-hidden />
          {CANDIDATA.rotuloAba}
        </button>
        <button
          type="button"
          className={modo === "busca" ? "is-active" : ""}
          aria-pressed={modo === "busca"}
          onClick={() => setModo("busca")}
        >
          <Search size={14} aria-hidden />
          Buscar emendas
        </button>
        <button
          type="button"
          className={modo === "parlamentares" ? "is-active" : ""}
          aria-pressed={modo === "parlamentares"}
          onClick={() => setModo("parlamentares")}
        >
          <Users size={14} aria-hidden />
          Por parlamentar
        </button>
      </div>

      {/*
        O miolo é quem rola, e a moldura ocupa a tela inteira.

        Antes não havia este invólucro: as seções eram filhas diretas da
        moldura, e a rolagem tinha sido resolvida pondo teto de altura no
        `.stats-window`. Como a moldura é a MESMA das janelas de Oportunidades
        e Estatísticas, o teto cortava as três — janela de 86% de altura com o
        mapa aparecendo por baixo. Um contêiner próprio devolve a rolagem a
        quem tem conteúdo longo sem tocar em quem divide a moldura.
      */}
      <div className="emendas-conteudo">

      {modo === "parlamentares" && rota.slug === null && (
        <SeletorParlamentar
          recorte={recorte}
          aoTrocarRecorte={(mudanca) => setRecorte((atual) => ({ ...atual, ...mudanca }))}
          filtros={filtrosParlamentares.dados}
          ordenar={ordenarRanking}
          aoOrdenar={setOrdenarRanking}
          aoAbrirPerfil={(slug) => (slug ? rota.abrirPerfil(slug) : rota.voltarAoRanking())}
        />
      )}

      {modo === "parlamentares" && rota.slug !== null && (
        <>
          <SeletorParlamentar
            key={rota.slug}
            recorte={recorte}
            aoTrocarRecorte={(mudanca) => setRecorte((atual) => ({ ...atual, ...mudanca }))}
            filtros={filtrosParlamentares.dados}
            ordenar={ordenarRanking}
            aoOrdenar={setOrdenarRanking}
            aoAbrirPerfil={(slug) => (slug ? rota.abrirPerfil(slug) : rota.voltarAoRanking())}
            slugAtual={rota.slug}
            compacto
          />
          <PerfilParlamentar
            key={`${rota.slug}`}
            slug={rota.slug}
            recorte={recorte}
            ordenar={ordenarRanking}
            filtros={filtrosParlamentares.dados}
            aoVoltar={rota.voltarAoRanking}
            aoAbrirPerfil={rota.abrirPerfil}
            aoIrParaOMapa={onClose}
          />
        </>
      )}

      {modo === "candidatura" && (
        <GuiaCandidatura
          janela={janela}
          aoTrocarJanela={setJanela}
          aoBuscar={(recorte) => {
            // Todo caminho que sai da guia chega na busca JÁ recortado pela
            // candidatura: um clique em "35 municípios parados" que abrisse a
            // busca no estado inteiro devolveria outra coisa.
            setRecorteDaGuia({
              anoMin,
              parlamentar: CANDIDATA.nomeCompleto,
              ...recorte,
            });
            setModo("busca");
          }}
        />
      )}

      {modo === "busca" && (
        <BuscaEmendas
          // A chave força a busca a remontar quando o recorte vindo da guia
          // muda: sem ela, o estado interno de filtros (que nasce do
          // filtroInicial) sobreviveria ao clique e o recorte seria ignorado.
          key={JSON.stringify(recorteDaGuia)}
          filtroInicial={{
            anoMin,
            ...(municipioIbge && recorteMunicipal
              ? { ibgeCode: municipioIbge }
              : {}),
            ...buscaInicial,
            ...recorteDaGuia,
          }}
          municipioNome={municipioNome}
        />
      )}

      {modo === "panorama" && (
      <>
      {/*
        O seletor fica no topo, antes de qualquer número: a janela temporal
        muda TODOS os valores da tela, então precisa estar visível junto deles
        e não escondida no fim. "Série completa" alcança 2010.
      */}
      <div className="emendas-janela" role="group" aria-label="Período">
        {JANELAS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={janela === item.id ? "is-active" : ""}
            onClick={() => setJanela(item.id)}
            aria-pressed={janela === item.id}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      {erro && (
        <p className="stats-window__erro" role="alert">
          {erro}
        </p>
      )}

      {resumo && (
        <>
          <section className="emendas-totais">
            <article>
              <span>Total destinado ao estado</span>
              <strong>{moeda(resumo.valor_total)}</strong>
              <small>
                {NUMERO.format(resumo.quantidade_emendas)} emendas ·{" "}
                {NUMERO.format(resumo.municipios_alcancados)} municípios
              </small>
            </article>
            <article>
              <span>Com partido identificado</span>
              <strong>{moeda(resumo.valor_com_partido)}</strong>
              <small>{porcentagem(resumo.valor_com_partido, resumo.valor_total)} do total</small>
            </article>
            <article>
              <span>Sem partido atribuível</span>
              <strong>{moeda(resumo.valor_sem_partido_atribuivel)}</strong>
              <small>bancada, comissão e relator geral</small>
            </article>
          </section>

          {/*
            O aviso é parte do dado, não decoração: enquanto a revisão do
            mapeamento parlamentar→partido não avança, a fatia sem legenda
            domina o gráfico. Esconder isso daria a impressão de que os
            partidos listados explicam o estado inteiro.
          */}
          <p className="emendas-cobertura">
            {resumo.valor_nao_identificado > 0 && (
              <>
                {moeda(resumo.valor_nao_identificado)} (
                {porcentagem(resumo.valor_nao_identificado, resumo.valor_total)}) são de
                emendas individuais ainda sem correspondência confirmada no cadastro do
                TSE.{" "}
              </>
            )}
            {resumo.valor_atribuido_sem_revisao > 0 && (
              <>
                {moeda(resumo.valor_atribuido_sem_revisao)} foram atribuídos
                automaticamente e aguardam revisão.
              </>
            )}
          </p>
        </>
      )}

      {!erro && execucaoCandidatura && (
        <section className="emendas-secao">
          <h3>Destinado vs desembolsado · {CANDIDATA.nomeTratamento}</h3>
          <div className="emendas-totais">
            <article>
              <span>Destinado em emendas assinadas {FLEXAO.dela}</span>
              <strong>{moeda(execucaoCandidatura.valorDestinado)}</strong>
              <small>estado inteiro, no período escolhido</small>
            </article>
            <article>
              <span>Desembolsado pela União</span>
              <strong>{moeda(execucaoCandidatura.valorDesembolsadoUniao)}</strong>
              <small>nos convênios correspondentes</small>
            </article>
          </div>
          <p className="emendas-cobertura">
            Convênio com mais de um autor entra na proporção das emendas
            assinadas por {FLEXAO.ela} — o desembolso não é dupla-contado
            entre coautores. Para o mapa e o ranking municipal {FLEXAO.dela},
            use a guia {CANDIDATA.rotuloAba} da aba Emendas do painel.
          </p>
        </section>
      )}

      {municipioIbge && !erro && (
        <div className="emendas-recorte">
          <button
            type="button"
            className={recorteMunicipal ? "is-active" : ""}
            onClick={() => setRecorteMunicipal(true)}
          >
            {municipioNome ?? "Município selecionado"}
          </button>
          <button
            type="button"
            className={recorteMunicipal ? "" : "is-active"}
            onClick={() => setRecorteMunicipal(false)}
          >
            Estado inteiro
          </button>
        </div>
      )}

      {!erro && (
      <>
      <section className="emendas-secao">
        <h3>
          Por partido{" "}
          {recorteMunicipal && municipioNome ? `· ${municipioNome}` : "· estado"}
        </h3>
        <RoscaComposicao
          colorirPorPartido
          fatias={partidos.map((item) => ({
            chave: item.partido,
            rotulo: rotularPartido(item.partido),
            valor: Number(item.valor_emendas),
            neutra: SEM_LEGENDA.has(item.partido),
          }))}
        />
        <ol className="emendas-barras">
          {partidos.map((item: EmendaPartido) => (
            <li
              key={item.partido}
              className={SEM_LEGENDA.has(item.partido) ? "is-sem-legenda" : ""}
            >
              <span className="emendas-barras__rotulo">{rotularPartido(item.partido)}</span>
              <span
                className="emendas-barras__trilho"
                aria-hidden
                style={{
                  // Proporção dentro do recorte exibido, não do estado: o
                  // denominador precisa ser o mesmo que a lista soma.
                  ["--fatia" as string]: `${
                    totalDoRecorte
                      ? (100 * Number(item.valor_emendas)) / totalDoRecorte
                      : 0
                  }%`,
                }}
              />
              <span className="emendas-barras__valor">
                {moeda(item.valor_emendas)}
                <small>{porcentagem(item.valor_emendas, totalDoRecorte)}</small>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="emendas-secao">
        <h3>Municípios com mais valor destinado</h3>
        {/* Os oito maiores mais um agregado: uma rosca com 246 fatias não é
            um gráfico, é ruído. O "demais municípios" existe para a soma
            continuar fechando com o total do estado. */}
        <RoscaComposicao
          maximoNaLegenda={9}
          fatias={[
            ...municipios.slice(0, 8).map((item) => ({
              chave: item.cod_municipio_ibge,
              rotulo: item.municipio_proponente,
              valor: Number(item.valor_emendas),
            })),
            ...(municipios.length > 8
              ? [
                  {
                    chave: "demais",
                    rotulo: `Demais ${municipios.length - 8} municípios`,
                    valor: municipios
                      .slice(8)
                      .reduce((soma, item) => soma + Number(item.valor_emendas), 0),
                    neutra: true,
                  },
                ]
              : []),
          ]}
        />
        <ol className="emendas-ranking">
          {municipios.slice(0, 25).map((item, indice) => (
            <li key={item.cod_municipio_ibge}>
              <span className="emendas-ranking__posicao">{indice + 1}</span>
              <span className="emendas-ranking__nome">{item.municipio_proponente}</span>
              <span
                className="emendas-ranking__trilho"
                aria-hidden
                style={{
                  ["--fatia" as string]: `${
                    maiorValorMunicipio
                      ? (100 * Number(item.valor_emendas)) / Number(maiorValorMunicipio)
                      : 0
                  }%`,
                }}
              />
              <span className="emendas-ranking__valor">
                {moeda(item.valor_emendas)}
                <small>{NUMERO.format(item.quantidade_emendas)} emendas</small>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="emendas-secao">
        <h3>
          Parlamentares{" "}
          {recorteMunicipal && municipioNome ? `· ${municipioNome}` : "· estado"}
        </h3>
        <RoscaComposicao
          maximoNaLegenda={9}
          fatias={[
            ...parlamentares.slice(0, 8).map((item) => ({
              chave: item.nome_parlamentar ?? "sem-nome",
              rotulo: item.nome_parlamentar ?? "Não informado",
              valor: Number(item.valor_emendas),
            })),
            ...(parlamentares.length > 8
              ? [
                  {
                    chave: "demais-parlamentares",
                    rotulo: `Demais ${parlamentares.length - 8}`,
                    valor: parlamentares
                      .slice(8)
                      .reduce((soma, item) => soma + Number(item.valor_emendas), 0),
                    neutra: true,
                  },
                ]
              : []),
          ]}
        />
        <table className="emendas-tabela">
          <thead>
            <tr>
              <th scope="col">Parlamentar</th>
              <th scope="col">Partido</th>
              <th scope="col">Emendas</th>
              <th scope="col">Valor</th>
            </tr>
          </thead>
          <tbody>
            {parlamentares.map((item) => (
              <tr key={`${item.nome_parlamentar}-${item.tipo_parlamentar}`}>
                <td>{item.nome_parlamentar ?? "Não informado"}</td>
                <td className={SEM_LEGENDA.has(item.partido) ? "is-sem-legenda" : ""}>
                  {rotularPartido(item.partido)}
                  {item.origem_do_partido === "automatico" && (
                    <small title="Atribuição automática, ainda sem revisão"> · não revisado</small>
                  )}
                </td>
                <td>{NUMERO.format(item.quantidade_emendas)}</td>
                <td>{moeda(item.valor_emendas)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      </>
      )}
      </>
      )}

      <footer className="emendas-rodape">
        Fonte: Transferegov (SICONV), emendas vinculadas a propostas de proponentes do
        estado. O recorte territorial é por município DO PROPONENTE, não pelo local de
        execução da obra.
      </footer>

      </div>
    </div>
  );
}

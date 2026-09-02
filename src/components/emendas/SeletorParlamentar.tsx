import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  GitCompareArrows,
  LoaderCircle,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useMemo, useState } from "react";
import {
  type ConsultaRanking,
  TAMANHO_DA_PAGINA_RANKING,
  useRankingParlamentares,
} from "../../hooks/useEmendasPerfil";
import { moeda } from "../../utils/emendasBusca";
import {
  EXPLICACAO_DESEMBOLSO_ATRIBUIDO,
  type FiltrosDisponiveis,
  type ItemRanking,
  type Metrica,
  type Ordenacao,
  type RecortePerfil,
  ROTULO_METRICA,
  ROTULO_ORDENACAO,
  ROTULO_TIPO_AUTORIA,
  TETO_DA_SELECAO,
  percentualPerfil,
  rotuloPartidoPerfil,
  rotuloPeriodo,
  rotuloTipo,
} from "../../utils/emendasPerfil";
import { BarraDeResumo } from "./BarraDeResumo";
import { ComparacaoSelecionados } from "./ComparacaoSelecionados";
import { Dica } from "./Dica";

/**
 * Topo da página de emendas por parlamentar: o seletor, os filtros e o
 * ranking geral — tudo lido do warehouse. Nenhum nome, número ou partido
 * mora neste arquivo; a lista de partidos, tipos, UFs e anos vem de
 * `/emendas/parlamentares/filtros`, e o ranking de `/emendas/parlamentares`.
 */

const NUMERO = new Intl.NumberFormat("pt-BR");

type Props = {
  recorte: RecortePerfil;
  aoTrocarRecorte: (mudanca: Partial<RecortePerfil>) => void;
  filtros: FiltrosDisponiveis | null;
  ordenar: Ordenacao;
  aoOrdenar: (ordenar: Ordenacao) => void;
  aoAbrirPerfil: (slug: string) => void;
  /** Slug em foco (quando o seletor é mostrado no topo de um perfil). */
  slugAtual?: string | null;
  /** No topo de um perfil: só o campo de troca, sem filtros nem ranking. */
  compacto?: boolean;
};

export function FiltrosDoRecorte({
  recorte,
  aoTrocarRecorte,
  filtros,
}: Pick<Props, "recorte" | "aoTrocarRecorte" | "filtros">) {
  const anos = useMemo(() => {
    const min = filtros?.anos.min ?? null;
    const max = filtros?.anos.max ?? null;
    if (min === null || max === null) return [];
    const lista: number[] = [];
    for (let ano = min; ano <= max; ano += 1) lista.push(ano);
    return lista;
  }, [filtros]);
  const tiposDoDado = filtros?.tipos_parlamentar ?? [];
  return (
    <div className="emendas-perfil__filtros" role="group" aria-label="Filtros do recorte">
      <label>
        <span>Período — início</span>
        <select
          value={recorte.anoMin ?? ""}
          onChange={(evento) =>
            aoTrocarRecorte({
              anoMin: evento.target.value ? Number(evento.target.value) : null,
            })
          }
        >
          <option value="">início da série</option>
          {anos.map((ano) => (
            <option key={ano} value={ano}>
              {ano}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Período — fim</span>
        <select
          value={recorte.anoMax ?? ""}
          onChange={(evento) =>
            aoTrocarRecorte({
              anoMax: evento.target.value ? Number(evento.target.value) : null,
            })
          }
        >
          <option value="">fim da série</option>
          {anos.map((ano) => (
            <option key={ano} value={ano}>
              {ano}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>UF do proponente</span>
        <select
          value={recorte.uf ?? ""}
          onChange={(evento) => aoTrocarRecorte({ uf: evento.target.value || null })}
        >
          <option value="">todas do recorte</option>
          {(filtros?.ufs ?? []).map((item) => (
            <option key={item.uf} value={item.uf}>
              {item.uf}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Tipo de autoria</span>
        <select
          value={recorte.tipoAutoria}
          onChange={(evento) => aoTrocarRecorte({ tipoAutoria: evento.target.value })}
        >
          {(filtros?.tipos_autoria ?? ["todos"]).map((tipo) => (
            <option key={tipo} value={tipo}>
              {ROTULO_TIPO_AUTORIA[tipo] ?? tipo}
            </option>
          ))}
          {tiposDoDado.map((item) => (
            <option key={item.tipo_parlamentar} value={item.tipo_parlamentar}>
              só {rotuloTipo(item.tipo_parlamentar).toLowerCase()} ({item.parlamentares})
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>
          Métrica
          <Dica
            rotulo="a métrica"
            texto={
              "Qual medida de dinheiro é a base do ranking, do rateio do desembolso e " +
              "do percentual de execução. As duas ficam visíveis nos cards; a métrica " +
              "escolhe qual delas manda na conta."
            }
          />
        </span>
        <select
          value={recorte.metrica}
          onChange={(evento) => aoTrocarRecorte({ metrica: evento.target.value as Metrica })}
        >
          {(filtros?.metricas ?? ["assinado", "cadastrado"]).map((metrica) => (
            <option key={metrica} value={metrica}>
              {ROTULO_METRICA[metrica as Metrica] ?? metrica}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function SeletorParlamentar({
  recorte,
  aoTrocarRecorte,
  filtros,
  ordenar,
  aoOrdenar,
  aoAbrirPerfil,
  slugAtual = null,
  compacto = false,
}: Props) {
  const [q, setQ] = useState("");
  const [partido, setPartido] = useState<string | null>(null);
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [pagina, setPagina] = useState(0);
  const [listaAberta, setListaAberta] = useState(false);
  /*
    Os filtros nascem RECOLHIDOS. Cinco selects ocupavam ~120px acima da
    tabela, e o que se lê nesta tela é a tabela: recolhidos, ela ganha essas
    linhas de altura sem perder nada — o resumo ao lado do botão diz, em texto,
    qual recorte está em vigor, então filtro escondido nunca é filtro
    esquecido.
  */
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const idDosFiltros = useId();
  const [comparando, setComparando] = useState(false);

  /*
    A seleção guarda a LINHA inteira, não só o slug: é ela que a comparação
    lado a lado usa, e assim as colunas comparadas são as mesmas que a tabela
    mostrou, medidas na mesma consulta. A barra de resumo é outra história —
    essa vai ao warehouse, porque deduplicar proposta e município exige saber
    quais são, e a linha só traz contagens.
  */
  const [selecionados, setSelecionados] = useState<Map<string, ItemRanking>>(
    () => new Map(),
  );

  // Mudar qualquer filtro volta à primeira página: "página 4 de 1" não é
  // uma resposta.
  useEffect(() => setPagina(0), [q, partido, ordenar, order, recorte]);

  /*
    Trocar o recorte zera a seleção. As linhas guardadas foram medidas com o
    filtro anterior; mantê-las produziria uma comparação em que uma coluna é da
    série inteira e a outra de um ano só, com a mesma cara. Some com o número
    em vez de apresentá-lo velho.
  */
  useEffect(() => {
    setSelecionados(new Map());
    setComparando(false);
  }, [recorte]);

  const consulta: ConsultaRanking = { q, partido, ordenar, order, pagina };
  const ranking = useRankingParlamentares(recorte, consulta);
  const resposta = ranking.dados;
  const total = resposta?.total ?? 0;
  const ultimaPagina = Math.max(0, Math.ceil(total / TAMANHO_DA_PAGINA_RANKING) - 1);

  const alternarOrdem = (chave: Ordenacao) => {
    if (chave === ordenar) setOrder((atual) => (atual === "desc" ? "asc" : "desc"));
    else {
      aoOrdenar(chave);
      setOrder("desc");
    }
  };

  const seta = (chave: Ordenacao) =>
    chave !== ordenar ? null : order === "desc" ? (
      <ArrowDown size={12} aria-hidden />
    ) : (
      <ArrowUp size={12} aria-hidden />
    );

  /* `order=desc` é "maior primeiro" — que em posição significa 1º no topo. */
  const ordemAria = (chave: Ordenacao): "ascending" | "descending" | "none" =>
    chave !== ordenar ? "none" : order === "desc" ? "descending" : "ascending";

  const rotuloValor = ROTULO_METRICA[recorte.metrica];

  const alternarSelecao = (item: ItemRanking) => {
    setSelecionados((atual) => {
      const proxima = new Map(atual);
      if (proxima.delete(item.parlamentar_slug)) return proxima;
      if (proxima.size >= TETO_DA_SELECAO) return atual;
      proxima.set(item.parlamentar_slug, item);
      return proxima;
    });
  };

  const slugsSelecionados = [...selecionados.keys()];
  /* Ordenados pela POSIÇÃO no ranking, não pela ordem dos cliques: a
     comparação lado a lado tem de ler como a tabela de onde veio. */
  const itensSelecionados = [...selecionados.values()].sort(
    (a, b) => a.posicao - b.posicao,
  );
  const selecaoCheia = selecionados.size >= TETO_DA_SELECAO;

  /* Resumo textual do recorte, para o botão de filtros dizer o que esconde. */
  const resumoDoRecorte = [
    rotuloPeriodo({ ano_min: recorte.anoMin, ano_max: recorte.anoMax }, filtros?.anos),
    recorte.uf ?? "todas as UFs",
    ROTULO_TIPO_AUTORIA[recorte.tipoAutoria] ?? rotuloTipo(recorte.tipoAutoria),
    ROTULO_METRICA[recorte.metrica].toLowerCase(),
  ].join(" · ");

  return (
    <section className="emendas-perfil__seletor" aria-label="Selecionar parlamentar">
      <div className="emendas-perfil__busca-linha">
        <label className="emendas-busca__campo emendas-perfil__campo">
          <Search size={15} aria-hidden />
          <input
            type="search"
            value={q}
            placeholder="Selecionar parlamentar — buscar por nome"
            aria-label="Selecionar parlamentar: buscar por nome"
            onFocus={() => setListaAberta(true)}
            onChange={(evento) => {
              setQ(evento.target.value);
              setListaAberta(true);
            }}
          />
          {ranking.carregando && <LoaderCircle size={14} className="spin" aria-hidden />}
          {q && (
            <button
              type="button"
              className="emendas-busca__limpar"
              onClick={() => setQ("")}
              aria-label="Limpar busca"
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </label>
        <button
          type="button"
          className={`emendas-perfil__todos${slugAtual === null ? " is-active" : ""}`}
          aria-pressed={slugAtual === null}
          onClick={() => {
            setListaAberta(false);
            aoAbrirPerfil("");
          }}
        >
          <Users size={14} aria-hidden />
          Todos os parlamentares
        </button>
        <label className="emendas-perfil__partido">
          <span>Partido</span>
          <select
            value={partido ?? ""}
            onChange={(evento) => setPartido(evento.target.value || null)}
          >
            <option value="">todos</option>
            {(filtros?.partidos ?? []).map((item) => (
              <option key={item.partido} value={item.partido}>
                {rotuloPartidoPerfil(item.partido)} ({item.parlamentares})
              </option>
            ))}
          </select>
        </label>
      </div>

      {listaAberta && q.trim() && resposta && (
        <ul className="emendas-perfil__sugestoes" role="listbox" aria-label="Parlamentares encontrados">
          {resposta.items.slice(0, 12).map((item) => (
            <li key={item.parlamentar_slug} role="option" aria-selected={item.parlamentar_slug === slugAtual}>
              <button
                type="button"
                onClick={() => {
                  setListaAberta(false);
                  aoAbrirPerfil(item.parlamentar_slug);
                }}
              >
                <strong>{item.nome_parlamentar ?? item.parlamentar_slug}</strong>
                <small>
                  {rotuloPartidoPerfil(item.partido)} · {rotuloTipo(item.tipo_parlamentar)} ·{" "}
                  {item.posicao}º de {NUMERO.format(total)}
                </small>
              </button>
            </li>
          ))}
          {resposta.items.length === 0 && (
            <li className="emendas-perfil__sugestoes-vazio">Nenhum parlamentar com esse nome no recorte.</li>
          )}
        </ul>
      )}

      <div className="emendas-perfil__filtros-caixa">
        <button
          type="button"
          className="emendas-perfil__filtros-gatilho"
          aria-expanded={filtrosAbertos}
          aria-controls={idDosFiltros}
          onClick={() => setFiltrosAbertos((atual) => !atual)}
        >
          <SlidersHorizontal size={14} aria-hidden />
          <span>Filtros do recorte</span>
          <small>{resumoDoRecorte}</small>
          {filtrosAbertos ? (
            <ChevronUp size={15} aria-hidden />
          ) : (
            <ChevronDown size={15} aria-hidden />
          )}
        </button>
        <div id={idDosFiltros} hidden={!filtrosAbertos}>
          <FiltrosDoRecorte
            recorte={recorte}
            aoTrocarRecorte={aoTrocarRecorte}
            filtros={filtros}
          />
        </div>
      </div>

      {compacto ? null : (
      <>
      <header className="emendas-perfil__ranking-topo">
        <h3>
          Ranking geral · {rotuloPeriodo({ ano_min: recorte.anoMin, ano_max: recorte.anoMax }, filtros?.anos)}
        </h3>
        {/*
          Comparar sai da seleção, e não de um campo de busca próprio: quem
          está lendo a tabela já sabe quem quer comparar — o trabalho é marcar,
          não procurar de novo.
        */}
        <button
          type="button"
          className={`emendas-perfil__comparar${comparando ? " is-active" : ""}`}
          aria-pressed={comparando}
          disabled={selecionados.size < 2}
          title={
            selecionados.size < 2
              ? "Marque ao menos dois parlamentares na tabela"
              : undefined
          }
          onClick={() => setComparando((atual) => !atual)}
        >
          <GitCompareArrows size={14} aria-hidden />
          Comparar selecionados
          {selecionados.size > 0 && <small>{NUMERO.format(selecionados.size)}</small>}
        </button>
      </header>

      {ranking.erro && (
        <p className="emendas-busca__erro" role="alert">
          {ranking.erro}
        </p>
      )}

      {resposta && (
        <>
          <p className="emendas-perfil__contagem">
            {NUMERO.format(total)} autores no recorte
            {resposta.medias.valor_base !== null && (
              <>
                {" "}
                · média de {rotuloValor.toLowerCase()}: {moeda(resposta.medias.valor_base)} ·
                média do percentual de execução: {percentualPerfil(resposta.medias.percentual_execucao)}
              </>
            )}
          </p>

          {selecaoCheia && (
            <p className="emendas-perfil__aviso-selecao" role="status">
              A seleção chegou ao teto de {TETO_DA_SELECAO} parlamentares.
              Desmarque alguém para trocar.
            </p>
          )}

          {/*
            Rolagem própria com cabeçalho grudado: com os filtros recolhidos a
            tabela ganhou altura, e altura sem cabeçalho fixo é rolar até o meio
            e não saber mais qual coluna é qual.
          */}
          <div className="emendas-busca__tabela-rolagem emendas-perfil__tabela-rolagem">
            <table className="emendas-perfil__tabela emendas-perfil__tabela--selecionavel">
              <thead>
                <tr>
                  <th scope="col" className="is-marca">
                    <span className="sr-only">Selecionar</span>
                  </th>
                  <th scope="col" className="is-num">
                    #
                  </th>
                  <th scope="col">Parlamentar</th>
                  <th scope="col">Partido</th>
                  <th scope="col">Tipo</th>
                  <ColunaOrdenavel
                    chave="valor"
                    rotulo={rotuloValor}
                    ordemAria={ordemAria}
                    seta={seta}
                    aoOrdenar={alternarOrdem}
                  />
                  <th scope="col" className="is-num">
                    Desembolsado pela União
                    <Dica
                      rotulo="o desembolso atribuído"
                      texto={EXPLICACAO_DESEMBOLSO_ATRIBUIDO}
                    />
                  </th>
                  <ColunaOrdenavel
                    chave="execucao"
                    rotulo="Execução"
                    ordemAria={ordemAria}
                    seta={seta}
                    aoOrdenar={alternarOrdem}
                  />
                  <ColunaOrdenavel
                    chave="propostas"
                    rotulo="Propostas"
                    ordemAria={ordemAria}
                    seta={seta}
                    aoOrdenar={alternarOrdem}
                  />
                  <ColunaOrdenavel
                    chave="municipios"
                    rotulo="Municípios"
                    ordemAria={ordemAria}
                    seta={seta}
                    aoOrdenar={alternarOrdem}
                  />
                </tr>
              </thead>
              <tbody>
                {resposta.items.map((item) => {
                  const marcado = selecionados.has(item.parlamentar_slug);
                  const nome = item.nome_parlamentar ?? item.parlamentar_slug;
                  return (
                    <tr
                      key={item.parlamentar_slug}
                      className={[
                        item.parlamentar_slug === slugAtual ? "is-atual" : "",
                        marcado ? "is-selecionada" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <td className="is-marca">
                        <input
                          type="checkbox"
                          checked={marcado}
                          disabled={!marcado && selecaoCheia}
                          aria-label={`Selecionar ${nome}`}
                          onChange={() => alternarSelecao(item)}
                        />
                      </td>
                      <td className="is-num">{item.posicao}</td>
                      <td>
                        <button
                          type="button"
                          className="emendas-perfil__link"
                          onClick={() => aoAbrirPerfil(item.parlamentar_slug)}
                        >
                          {nome}
                        </button>
                      </td>
                      <td>{rotuloPartidoPerfil(item.partido)}</td>
                      <td>{rotuloTipo(item.tipo_parlamentar)}</td>
                      <td className="is-num">{moeda(item.valor_base)}</td>
                      <td className="is-num">{moeda(item.desembolso_atribuido)}</td>
                      <td className="is-num">{percentualPerfil(item.percentual_execucao)}</td>
                      <td className="is-num">{NUMERO.format(item.propostas)}</td>
                      <td className="is-num">{NUMERO.format(item.municipios)}</td>
                    </tr>
                  );
                })}
                {resposta.items.length === 0 && (
                  <tr>
                    <td colSpan={10} className="emendas-busca__vazio">
                      Nenhum parlamentar neste recorte.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* A barra fecha a tabela: é o total do que está marcado nela. */}
          <BarraDeResumo
            slugs={slugsSelecionados}
            recorte={recorte}
            teto={TETO_DA_SELECAO}
          />

          {comparando && (
            <ComparacaoSelecionados
              itens={itensSelecionados}
              recorte={recorte}
              aoFechar={() => setComparando(false)}
              aoRemover={(slug) =>
                setSelecionados((atual) => {
                  const proxima = new Map(atual);
                  proxima.delete(slug);
                  return proxima;
                })
              }
              aoAbrirPerfil={aoAbrirPerfil}
            />
          )}

          {ultimaPagina > 0 && (
            <nav className="emendas-busca__paginacao" aria-label="Páginas do ranking">
              <button type="button" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>
                Anterior
              </button>
              <span>
                Página {pagina + 1} de {ultimaPagina + 1}
              </span>
              <button
                type="button"
                disabled={pagina >= ultimaPagina}
                onClick={() => setPagina((p) => p + 1)}
              >
                Próxima
              </button>
            </nav>
          )}
        </>
      )}
      </>
      )}
    </section>
  );
}

/**
 * Cabeçalho de coluna que ordena ao clique.
 *
 * Só as quatro colunas que o warehouse sabe ordenar viram botão. Fazer
 * "Partido" ou "Tipo" parecerem clicáveis para depois não ordenar seria pior
 * que não oferecer — e ordenar só a página visível seria pior ainda: daria um
 * ranking que muda de dono conforme a página em que se está.
 */
function ColunaOrdenavel({
  chave,
  rotulo,
  ordemAria,
  seta,
  aoOrdenar,
}: {
  chave: Ordenacao;
  rotulo: string;
  ordemAria: (chave: Ordenacao) => "ascending" | "descending" | "none";
  seta: (chave: Ordenacao) => ReactNode;
  aoOrdenar: (chave: Ordenacao) => void;
}) {
  return (
    <th scope="col" className="is-num is-ordenavel" aria-sort={ordemAria(chave)}>
      <button
        type="button"
        onClick={() => aoOrdenar(chave)}
        title={`Ordenar por ${(ROTULO_ORDENACAO[chave] ?? rotulo).toLowerCase()}`}
      >
        {rotulo}
        {seta(chave)}
      </button>
    </th>
  );
}

import { ArrowDown, ArrowUp, LoaderCircle, Search, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  type ConsultaRanking,
  TAMANHO_DA_PAGINA_RANKING,
  useRankingParlamentares,
} from "../../hooks/useEmendasPerfil";
import { moeda } from "../../utils/emendasBusca";
import {
  type FiltrosDisponiveis,
  type Metrica,
  type Ordenacao,
  type RecortePerfil,
  ROTULO_METRICA,
  ROTULO_ORDENACAO,
  ROTULO_TIPO_AUTORIA,
  percentualPerfil,
  rotuloPartidoPerfil,
  rotuloPeriodo,
  rotuloTipo,
} from "../../utils/emendasPerfil";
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

  // Mudar qualquer filtro volta à primeira página: "página 4 de 1" não é
  // uma resposta.
  useEffect(() => setPagina(0), [q, partido, ordenar, order, recorte]);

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

  const rotuloValor = ROTULO_METRICA[recorte.metrica];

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

      <FiltrosDoRecorte recorte={recorte} aoTrocarRecorte={aoTrocarRecorte} filtros={filtros} />

      {compacto ? null : (
      <>
      <header className="emendas-perfil__ranking-topo">
        <h3>
          Ranking geral · {rotuloPeriodo(recorte === null ? { ano_min: null, ano_max: null } : { ano_min: recorte.anoMin, ano_max: recorte.anoMax }, filtros?.anos)}
        </h3>
        <div className="emendas-perfil__ordenar" role="group" aria-label="Ordenar por">
          <span>Ordenar por</span>
          {(filtros?.ordenacoes ?? ["valor", "execucao", "propostas", "municipios"]).map((chave) => (
            <button
              key={chave}
              type="button"
              className={ordenar === chave ? "is-active" : ""}
              aria-pressed={ordenar === chave}
              onClick={() => alternarOrdem(chave as Ordenacao)}
            >
              {chave === "valor" ? rotuloValor : ROTULO_ORDENACAO[chave as Ordenacao] ?? chave}
              {seta(chave as Ordenacao)}
            </button>
          ))}
        </div>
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
          <div className="emendas-busca__tabela-rolagem">
            <table className="emendas-perfil__tabela">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Parlamentar</th>
                  <th scope="col">Partido</th>
                  <th scope="col">Tipo</th>
                  <th scope="col" className="is-num">
                    {rotuloValor}
                  </th>
                  <th scope="col" className="is-num">
                    Desembolso atribuído
                  </th>
                  <th scope="col" className="is-num">
                    Execução
                  </th>
                  <th scope="col" className="is-num">
                    Propostas
                  </th>
                  <th scope="col" className="is-num">
                    Municípios
                  </th>
                </tr>
              </thead>
              <tbody>
                {resposta.items.map((item) => (
                  <tr
                    key={item.parlamentar_slug}
                    className={item.parlamentar_slug === slugAtual ? "is-atual" : ""}
                  >
                    <td className="is-num">{item.posicao}</td>
                    <td>
                      <button
                        type="button"
                        className="emendas-perfil__link"
                        onClick={() => aoAbrirPerfil(item.parlamentar_slug)}
                      >
                        {item.nome_parlamentar ?? item.parlamentar_slug}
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
                ))}
                {resposta.items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="emendas-busca__vazio">
                      Nenhum parlamentar neste recorte.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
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

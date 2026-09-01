import {
  ArrowDown,
  ArrowUp,
  Download,
  LoaderCircle,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CANDIDATA, FLEXAO } from "../../config/campanha";
import {
  TAMANHO_DA_PAGINA,
  useBuscaEmendas,
  useDetalheEmenda,
  useExportacaoDaBusca,
  useFacetasDeEmendas,
  type OrdenacaoBusca,
} from "../../hooks/useBuscaEmendas";
import { JANELAS } from "../../hooks/useEmendas";
import { downloadTextFile } from "../../utils/browser";
import {
  COLUNAS_BUSCA,
  FILTROS_VAZIOS,
  type EixoDeFaceta,
  type EmendaCandidata,
  type FiltroAtivo,
  type FiltrosBusca,
  type LinhaEmenda,
  type ValorDeFaceta,
  CASOU_POR_ROTULO,
  campoDominante,
  csvDaBusca,
  explicacaoDoRateio,
  filtrosAtivosDetalhados,
  leituraDoDesembolso,
  marcaDoRateio,
  moeda,
  nomeDoArquivoCsv,
  paraNumero,
  planoDeExportacao,
  removerFiltro,
  rotuloAutor,
  rotuloDeValor,
  rotuloNumeroEmenda,
  rotuloPartido,
} from "../../utils/emendasBusca";
import { contar } from "../../utils/emendasPanorama";

/**
 * Busca de emendas — a única tela da aba que desce ao GRÃO.
 *
 * O resto da aba responde "quanto o estado recebeu e de quem"; aqui a
 * pergunta é outra: "cadê a emenda tal". Isso muda três coisas no desenho.
 *
 * **O escopo é o estado inteiro, não a candidatura.** Restringir a busca às
 * 108 emendas da candidatura faria a maioria das buscas falhar — o alvo em
 * geral é uma emenda de outra pessoa, que é justamente o que se quer
 * conferir. Por isso o autor aparece em TODA linha, e não só quando o recorte
 * muda: numa lista estadual, "de quem é isto" é parte do resultado, não
 * contexto.
 *
 * **O número da emenda devolve lista.** No RS são 1.428 números para 4.635
 * emendas, e `20230001` sozinho reaparece em 22 chaves e 14 anos. Quem
 * localiza uma emenda é a chave; a tela mostra as candidatas e deixa a
 * escolha com quem procurou.
 *
 * **A tela nunca escreve R$ 0,00 onde não houve apuração.** Desembolso tem
 * três estados, e dois deles são ausências de tipos diferentes.
 */

const NUMERO = new Intl.NumberFormat("pt-BR");

type Props = {
  /** Filtro inicial, vindo da aba do painel (modo atual já aplicado). */
  filtroInicial?: Partial<FiltrosBusca>;
  municipioNome?: string | null;
};

export function BuscaEmendas({ filtroInicial, municipioNome }: Props) {
  const [filtros, setFiltros] = useState<FiltrosBusca>(() => ({
    ...FILTROS_VAZIOS,
    ...filtroInicial,
  }));
  const [ordenacao, setOrdenacao] = useState<OrdenacaoBusca>({
    sortBy: "valor",
    order: "desc",
  });
  const [pagina, setPagina] = useState(0);
  const [chaveAberta, setChaveAberta] = useState<string | null>(null);
  const [filtrosVisiveis, setFiltrosVisiveis] = useState(
    // Abre já com o painel à vista quando a busca nasce filtrada (vindo da
    // aba ou da guia): filtro invisível é pior que nenhum.
    () => filtrosAtivosDetalhados({ ...FILTROS_VAZIOS, ...filtroInicial }).length > 0,
  );

  const { carregando, erro, resposta } = useBuscaEmendas(
    filtros,
    ordenacao,
    pagina,
  );
  // As facetas só são pedidas com o painel aberto: elas custam uma passada
  // por eixo, e quem nunca abre os filtros não deveria pagar por isso.
  const { facetas } = useFacetasDeEmendas(filtros, filtrosVisiveis);
  const exportacao = useExportacaoDaBusca();

  // Trocar filtro ou ordenação volta para a primeira página: manter o
  // deslocamento antigo mostraria "página 7 de 2" e uma lista vazia que
  // parece "não achei nada".
  const trocarFiltro = useCallback((mudanca: Partial<FiltrosBusca>) => {
    setFiltros((atual) => ({ ...atual, ...mudanca }));
    setPagina(0);
  }, []);

  const ordenarPor = useCallback((sortBy: string) => {
    setOrdenacao((atual) =>
      atual.sortBy === sortBy
        ? { sortBy, order: atual.order === "desc" ? "asc" : "desc" }
        : { sortBy, order: "desc" },
    );
    setPagina(0);
  }, []);

  const total = resposta?.total ?? 0;
  const teto = resposta?.teto_exportacao ?? 0;
  const ultimaPagina = Math.max(0, Math.ceil(total / TAMANHO_DA_PAGINA) - 1);
  const plano = useMemo(() => planoDeExportacao(total, teto), [total, teto]);
  // O crachá conta o que o PAINEL controla (as fichas removíveis). O termo
  // digitado e o escopo "Só {candidatura}" ficam de fora: cada um já tem seu
  // próprio indicador na tela, e um "Filtros 1" sem ficha nenhuma abaixo
  // parecia um contador quebrado.
  const quantosFiltros = filtrosAtivosDetalhados(filtros).length;
  // Os cortes das faixas vêm do motor, não de uma cópia aqui: a contagem que
  // a faceta promete e o filtro que a tela aplica têm de ser os mesmos.
  const faixasDeValor = useMemo(
    () => facetas?.eixos.find((eixo) => eixo.eixo === "valor")?.valores ?? [],
    [facetas],
  );

  const exportar = useCallback(async () => {
    if (!resposta || plano.situacao !== "cabe") return;
    const completo = await exportacao.baixar(
      filtros,
      ordenacao,
      resposta.total,
      resposta.teto_exportacao,
    );
    if (!completo) return;
    downloadTextFile(
      csvDaBusca(completo.items),
      nomeDoArquivoCsv(filtros),
      "text/csv;charset=utf-8",
    );
  }, [exportacao, filtros, ordenacao, plano.situacao, resposta]);

  return (
    <section className="emendas-busca">
      <header className="emendas-busca__topo">
        <label className="emendas-busca__campo">
          <Search size={15} aria-hidden />
          <input
            type="search"
            value={filtros.q}
            placeholder="Número da emenda, código da proposta, município, proponente ou parlamentar"
            aria-label="Buscar emendas"
            onChange={(evento) => trocarFiltro({ q: evento.target.value })}
          />
          {carregando && <LoaderCircle size={14} className="spin" aria-hidden />}
          {filtros.q && !carregando && (
            <button
              type="button"
              className="emendas-busca__limpar"
              onClick={() => trocarFiltro({ q: "" })}
              aria-label="Limpar busca"
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </label>

        {/*
          Alternador de escopo. Fica ao lado da caixa e não escondido nos
          filtros porque muda o UNIVERSO da busca, e não um recorte dentro
          dele — quem procura precisa saber, antes de ler "0 resultados", se
          procurou no estado ou só na candidatura.
        */}
        <div className="emendas-busca__escopo" role="group" aria-label="Escopo">
          <button
            type="button"
            className={filtros.parlamentar ? "" : "is-active"}
            aria-pressed={!filtros.parlamentar}
            onClick={() => trocarFiltro({ parlamentar: null })}
          >
            Todas
          </button>
          <button
            type="button"
            className={filtros.parlamentar ? "is-active" : ""}
            aria-pressed={Boolean(filtros.parlamentar)}
            onClick={() => trocarFiltro({ parlamentar: CANDIDATA.nomeCompleto })}
          >
            Só {CANDIDATA.rotuloAba}
          </button>
        </div>

        <button
          type="button"
          className={`emendas-busca__filtros-toggle${filtrosVisiveis ? " is-active" : ""}`}
          onClick={() => setFiltrosVisiveis((atual) => !atual)}
          aria-expanded={filtrosVisiveis}
        >
          <SlidersHorizontal size={14} aria-hidden />
          Filtros
          {quantosFiltros > 0 && <small>{quantosFiltros}</small>}
        </button>
      </header>

      <div className="emendas-busca__janela" role="group" aria-label="Período">
        {JANELAS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={filtros.anoMin === item.anoMin ? "is-active" : ""}
            aria-pressed={filtros.anoMin === item.anoMin}
            onClick={() => trocarFiltro({ anoMin: item.anoMin })}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      {/*
        As fichas ficam FORA do painel: elas dizem o que está filtrando agora,
        e precisam continuar visíveis depois de fechar os filtros — senão o
        resultado some pela metade sem nada na tela explicando por quê.
      */}
      <FichasDeFiltro
        filtros={filtros}
        faixas={faixasDeValor}
        municipioNome={municipioNome}
        aoRemover={(campo) => trocarFiltro(removerFiltro(campo))}
        aoLimparTudo={() =>
          trocarFiltro({
            ...FILTROS_VAZIOS,
            q: filtros.q,
            anoMin: filtros.anoMin,
          })
        }
      />

      {filtrosVisiveis && (
        <PainelDeFiltros
          filtros={filtros}
          facetas={facetas?.eixos ?? []}
          aoTrocar={trocarFiltro}
        />
      )}

      {erro && (
        <p className="emendas-busca__erro" role="alert">
          {erro}
        </p>
      )}

      {!erro && resposta && (
        <ResumoDaBusca resposta={resposta} filtros={filtros} />
      )}

      {!erro && resposta && resposta.candidatas.length > 1 && (
        <EscolhaDeCandidatas
          candidatas={resposta.candidatas}
          termo={resposta.termo.texto ?? ""}
          aoEscolher={(chave) => trocarFiltro({ q: chave })}
        />
      )}

      {!erro && resposta && resposta.items.length > 0 && (
        <>
          <div className="emendas-busca__tabela-rolagem">
            <table className="emendas-busca__tabela">
              <thead>
                <tr>
                  {COLUNAS_BUSCA.map((coluna) => (
                    <th key={coluna.chave} scope="col">
                      {coluna.sortBy ? (
                        <button
                          type="button"
                          onClick={() => ordenarPor(coluna.sortBy)}
                          aria-sort={
                            ordenacao.sortBy === coluna.sortBy
                              ? ordenacao.order === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          {coluna.rotulo}
                          {ordenacao.sortBy === coluna.sortBy &&
                            (ordenacao.order === "asc" ? (
                              <ArrowUp size={12} aria-hidden />
                            ) : (
                              <ArrowDown size={12} aria-hidden />
                            ))}
                        </button>
                      ) : (
                        coluna.rotulo
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resposta.items.map((linha) => (
                  <LinhaDaBusca
                    key={linha.registro_id}
                    linha={linha}
                    leituraDominante={campoDominante(
                      resposta.termo.interpretacoes,
                    )}
                    aberta={chaveAberta === linha.chave_emenda}
                    aoAbrir={() =>
                      setChaveAberta((atual) =>
                        atual === linha.chave_emenda ? null : linha.chave_emenda,
                      )
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>

          <nav className="emendas-busca__paginacao" aria-label="Páginas">
            <button
              type="button"
              disabled={pagina === 0}
              onClick={() => setPagina((atual) => Math.max(0, atual - 1))}
            >
              Anterior
            </button>
            <span>
              {NUMERO.format(pagina * TAMANHO_DA_PAGINA + 1)}–
              {NUMERO.format(
                Math.min((pagina + 1) * TAMANHO_DA_PAGINA, resposta.total),
              )}{" "}
              de {NUMERO.format(resposta.total)}
            </span>
            <button
              type="button"
              disabled={pagina >= ultimaPagina}
              onClick={() => setPagina((atual) => Math.min(ultimaPagina, atual + 1))}
            >
              Próxima
            </button>
          </nav>
        </>
      )}

      {!erro && resposta && resposta.items.length === 0 && !carregando && (
        <p className="emendas-busca__vazio">
          Nenhuma emenda encontrada
          {filtros.q ? ` para "${filtros.q}"` : ""}
          {filtros.parlamentar
            ? ` nas emendas assinadas ${FLEXAO.dela}`
            : " no estado"}
          , no período escolhido.{" "}
          {filtros.parlamentar
            ? "Tente em Todas: a emenda pode ser de outro autor."
            : "Confira o período — a série completa alcança 2010."}
        </p>
      )}

      {/*
        O teto é declarado ANTES de exportar, e a exportação some quando o
        resultado não cabe. Um CSV cortado no teto é pior que nenhum: quem
        abre a planilha não tem como saber que ela está incompleta, e vai
        somar a coluna.
      */}
      {!erro && resposta && (
        <footer className="emendas-busca__exportar">
          <div>
            <button
              type="button"
              disabled={plano.situacao !== "cabe" || exportacao.exportando}
              onClick={() => void exportar()}
            >
              {exportacao.exportando ? (
                <LoaderCircle size={14} className="spin" aria-hidden />
              ) : (
                <Download size={14} aria-hidden />
              )}
              Exportar CSV
            </button>
            <p
              className={
                plano.situacao === "excede"
                  ? "emendas-busca__teto is-bloqueado"
                  : "emendas-busca__teto"
              }
            >
              {plano.mensagem}
            </p>
          </div>
          {exportacao.erro && (
            <p className="emendas-busca__erro" role="alert">
              {exportacao.erro}
            </p>
          )}
        </footer>
      )}

      {chaveAberta && (
        <DetalheDaEmenda
          chave={chaveAberta}
          onFechar={() => setChaveAberta(null)}
        />
      )}
    </section>
  );
}

/**
 * Cabeçalho do resultado: quantas emendas, e COMO o termo foi lido.
 *
 * A leitura do termo é parte do resultado, não enfeite. Quando "784407" casa
 * como código de proposta E como número de convênio, as duas contagens
 * aparecem — e cada linha da tabela mostra por qual delas entrou. Uma busca
 * que escolhesse uma das duas em silêncio devolveria metade do resultado sem
 * nenhum sinal na tela.
 */
function ResumoDaBusca({
  resposta,
  filtros,
}: {
  resposta: NonNullable<ReturnType<typeof useBuscaEmendas>["resposta"]>;
  filtros: FiltrosBusca;
}) {
  const { termo } = resposta;
  return (
    <div className="emendas-busca__resumo">
      {/*
        Dois números, e não um: "116 registros" e "22 emendas" são respostas
        diferentes para a mesma busca, porque uma emenda rega várias
        propostas. Mostrar só o primeiro faria 116 parecer 116 emendas — e a
        contagem é do resultado INTEIRO, não da página, senão o cabeçalho
        mudaria a cada clique em "Próxima".
      */}
      <p>
        <strong>{NUMERO.format(resposta.emendas_distintas)}</strong>{" "}
        {resposta.emendas_distintas === 1 ? "emenda" : "emendas"} ·{" "}
        {NUMERO.format(resposta.total)}{" "}
        {resposta.total === 1 ? "registro" : "registros"} (emenda × proposta)
        {filtros.parlamentar ? ` · só ${CANDIDATA.rotuloAba}` : " · estado inteiro"}
      </p>
      {termo.texto && termo.interpretacoes.length > 0 && (
        <p className="emendas-busca__leitura">
          {/*
            As leituras saem POR CAMPO com a contagem de cada um, no texto
            livre inclusive. O caso que exige isso: "pimenta" casa 402
            registros pelo parlamentar e 1 pelo objeto da proposta (uma ponte
            sobre um arroio homônimo, de outro autor) — resumido a "procurado
            como texto", o total se confundia com o número da candidatura.
          */}
          {termo.texto_livre ? "Procurado como texto — casou " : "Lido como "}
          {termo.interpretacoes.map((item, indice) => (
            <span key={item.campo}>
              {indice > 0 &&
                (indice === termo.interpretacoes.length - 1 ? " e " : ", ")}
              <strong>{item.rotulo}</strong> ({NUMERO.format(item.total)})
            </span>
          ))}
          {termo.interpretacoes.length > 1 && (
            <>
              {" "}
              — leituras diferentes do mesmo termo; as linhas das leituras
              menores saem etiquetadas na coluna Emenda.
            </>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * Escolha entre emendas que compartilham o mesmo número.
 *
 * É a resposta direta à armadilha central do dado: `numero_emenda` NÃO
 * identifica emenda. Digitar `20230001` casa 22 emendas diferentes e 116
 * registros; sem esta lista, as 22 candidatas ficariam espalhadas por três
 * páginas de registros e quem procurou não teria como escolher qual queria.
 *
 * Cada candidata mostra o que distingue uma da outra — autor, ano, alcance e
 * valor —, e clicar troca a busca pela CHAVE, que é o identificador de
 * verdade.
 */
function EscolhaDeCandidatas({
  candidatas,
  termo,
  aoEscolher,
}: {
  candidatas: EmendaCandidata[];
  termo: string;
  aoEscolher: (chave: string) => void;
}) {
  return (
    <div className="emendas-busca__candidatas">
      <p>
        <strong>{termo}</strong> pertence a {NUMERO.format(candidatas.length)}{" "}
        emendas diferentes — o número se repete entre programas e anos. Escolha
        qual você procura, ou percorra todos os registros na lista abaixo.
      </p>
      <ul>
        {candidatas.map((candidata) => (
          <li key={candidata.chave_emenda}>
            <button type="button" onClick={() => aoEscolher(candidata.chave_emenda)}>
              <span className="emendas-busca__candidata-autor">
                {rotuloAutor(candidata)}
                <small>{rotuloPartido(candidata.partido)}</small>
              </span>
              <span className="emendas-busca__candidata-ano">
                {candidata.primeiro_ano === candidata.ultimo_ano
                  ? candidata.primeiro_ano
                  : `${candidata.primeiro_ano}–${candidata.ultimo_ano}`}
              </span>
              <span className="emendas-busca__candidata-alcance">
                {NUMERO.format(candidata.quantidade_municipios)}{" "}
                {candidata.quantidade_municipios === 1 ? "município" : "municípios"}
              </span>
              <span className="emendas-busca__candidata-valor">
                {moeda(candidata.valor_destinado)}
                <small>destinado</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LinhaDaBusca({
  linha,
  leituraDominante,
  aberta,
  aoAbrir,
}: {
  linha: LinhaEmenda;
  /** A leitura de maior contagem do resultado, quando houve mais de uma. */
  leituraDominante: string | null;
  aberta: boolean;
  aoAbrir: () => void;
}) {
  const desembolso = leituraDoDesembolso(linha);
  const marca = marcaDoRateio(linha);
  const semNumero = rotuloNumeroEmenda(linha) === "sem número informado";
  const semAutor = !linha.nome_parlamentar?.trim();
  // Etiqueta as linhas que só entraram por uma leitura MENOR do termo: são as
  // que surpreendem (a ponte no objeto da proposta, o número de convênio que
  // coincide com um id). Etiquetar também as centenas da leitura principal
  // seria ruído repetido em toda linha.
  const leiturasMenores =
    leituraDominante && !linha.casou_por.includes(leituraDominante)
      ? linha.casou_por.filter((campo) => campo !== leituraDominante)
      : [];
  return (
    <tr className={aberta ? "is-aberta" : ""}>
      <td>
        <button
          type="button"
          className="emendas-busca__chave"
          onClick={aoAbrir}
          aria-expanded={aberta}
          title={linha.chave_emenda}
        >
          <span className={semNumero ? "is-ausente" : ""}>
            {rotuloNumeroEmenda(linha)}
          </span>
        </button>
        {leiturasMenores.length > 0 && (
          <small className="emendas-busca__casou">
            {leiturasMenores
              .map((campo) => CASOU_POR_ROTULO[campo] ?? campo)
              .join(", ")}
          </small>
        )}
      </td>
      <td>{linha.ano_emenda ?? "—"}</td>
      <td>
        {/* Autor em TODA linha: a busca é estadual, e "de quem é isto" faz
            parte do resultado. */}
        <span className={semAutor ? "is-ausente" : ""}>{rotuloAutor(linha)}</span>
        {linha.tipo_parlamentar && linha.tipo_parlamentar !== "INDIVIDUAL" && (
          <small>{linha.tipo_parlamentar.toLowerCase()}</small>
        )}
      </td>
      <td>{rotuloPartido(linha.partido)}</td>
      <td>{linha.municipio_proponente ?? "—"}</td>
      <td className="emendas-busca__proponente" title={linha.nome_proponente ?? ""}>
        {linha.nome_proponente ?? "—"}
      </td>
      <td className="emendas-busca__valor">{moeda(linha.valor_destinado)}</td>
      <td className="emendas-busca__valor">
        <span className={desembolso.tipo === "ausencia" ? "is-ausente" : ""}>
          {desembolso.texto}
        </span>
        {marca && (
          <small
            className={marca === "estimativa" ? "is-estimativa" : ""}
            title={explicacaoDoRateio(linha) ?? undefined}
          >
            {marca === "estimativa" ? "estimativa" : "do convênio"}
          </small>
        )}
      </td>
      <td className="emendas-busca__situacao">
        <span>{linha.situacao_proposta ?? "—"}</span>
        {linha.situacao_convenio && <small>{linha.situacao_convenio}</small>}
      </td>
    </tr>
  );
}

/**
 * Fichas dos filtros ativos: o que está recortando o resultado, agora.
 *
 * Existem porque um filtro invisível é pior que nenhum. Fechado o painel, a
 * lista continua recortada, e sem as fichas a única pista seria o número de
 * resultados ter caído — que se confunde com "não achei nada". Cada ficha
 * remove só o seu eixo; "limpar" some quando não há o que limpar.
 */
function FichasDeFiltro({
  filtros,
  faixas,
  municipioNome,
  aoRemover,
  aoLimparTudo,
}: {
  filtros: FiltrosBusca;
  faixas: ValorDeFaceta[];
  municipioNome?: string | null;
  aoRemover: (campo: FiltroAtivo["campo"]) => void;
  aoLimparTudo: () => void;
}) {
  const ativos = filtrosAtivosDetalhados(filtros, faixas);
  if (ativos.length === 0) return null;
  return (
    <div className="emendas-busca__fichas" role="group" aria-label="Filtros ativos">
      {ativos.map((ficha) => (
        <button
          key={`${ficha.eixo}-${ficha.rotuloValor}`}
          type="button"
          onClick={() => aoRemover(ficha.campo)}
          title={`Remover filtro de ${ficha.rotuloEixo.toLowerCase()}`}
        >
          <span className="emendas-busca__ficha-eixo">{ficha.rotuloEixo}</span>
          <span>
            {/* O código IBGE não diz nada a ninguém: quando o mapa sabe o
                nome do município, é o nome que aparece na ficha. */}
            {ficha.campo === "ibgeCode" && municipioNome
              ? municipioNome
              : ficha.rotuloValor}
          </span>
          <X size={11} aria-hidden />
        </button>
      ))}
      {ativos.length > 1 && (
        <button
          type="button"
          className="emendas-busca__ficha-limpar"
          onClick={aoLimparTudo}
        >
          Limpar filtros
        </button>
      )}
    </div>
  );
}

/**
 * Painel de filtros, com a contagem de cada opção ao lado dela.
 *
 * Duas formas para dois tamanhos de eixo, e não uma fileira de dropdowns
 * iguais:
 *
 * - **Poucos valores** (desembolso 3, tipo de autoria 5, abrangência 5, faixa
 *   5) viram fichas clicáveis, todas visíveis ao mesmo tempo. É o formato que
 *   deixa comparar as opções antes de escolher — e é o que impede os três
 *   estados de desembolso de virarem um "só com desembolso" binário, que
 *   apagaria a diferença entre "não há convênio" e "convênio parado".
 * - **Dezenas de valores** (partido 26, situação da proposta 13, do convênio
 *   19, natureza 9) viram lista com busca própria, rolável, ordenada por
 *   quantidade.
 *
 * Município (497) e proponente (1.181) não estão aqui de propósito: uma lista
 * desse tamanho não é filtro, é um segundo resultado. Esses dois se alcançam
 * pela caixa de busca, que os reconhece pelo nome ou pelo código.
 *
 * Toda contagem vem da faceta, que conta cada eixo com todos os filtros MENOS
 * o dele — escolher "PT" não zera a contagem dos outros partidos.
 */
function PainelDeFiltros({
  filtros,
  facetas,
  aoTrocar,
}: {
  filtros: FiltrosBusca;
  facetas: EixoDeFaceta[];
  aoTrocar: (mudanca: Partial<FiltrosBusca>) => void;
}) {
  const porEixo = new Map(facetas.map((eixo) => [eixo.eixo, eixo]));

  /** Eixo escolhido por ficha: poucos valores, todos à vista. */
  const emFichas = (eixo: string, campo: keyof FiltrosBusca) => {
    const faceta = porEixo.get(eixo);
    if (!faceta || faceta.valores.length === 0) return null;
    const atual = filtros[campo];
    return (
      <fieldset key={eixo} className="emendas-busca__eixo">
        <legend>{faceta.rotulo}</legend>
        <div className="emendas-busca__opcoes">
          {faceta.valores.map((item) => {
            const escolhido = atual === item.valor;
            return (
              <button
                key={item.valor || "(vazio)"}
                type="button"
                className={escolhido ? "is-active" : ""}
                aria-pressed={escolhido}
                // Clicar no que já está escolhido remove: é como se desfaz
                // sem procurar a ficha lá em cima.
                onClick={() =>
                  aoTrocar({ [campo]: escolhido ? null : item.valor } as Partial<FiltrosBusca>)
                }
              >
                {rotuloDeValor(eixo, item.valor, item.rotulo)}
                <small>{NUMERO.format(item.registros)}</small>
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  };

  return (
    <div className="emendas-busca__filtros">
      {emFichas("desembolso", "desembolso")}
      {emFichas("tipo_parlamentar", "tipoParlamentar")}
      {emFichas("abrangencia", "abrangencia")}
      <FaixaDeValor
        faceta={porEixo.get("valor")}
        filtros={filtros}
        aoTrocar={aoTrocar}
      />
      <ListaDeFiltro
        faceta={porEixo.get("partido")}
        valorAtual={filtros.partido}
        aoEscolher={(valor) => aoTrocar({ partido: valor })}
      />
      <ListaDeFiltro
        faceta={porEixo.get("natureza")}
        valorAtual={filtros.natureza}
        aoEscolher={(valor) => aoTrocar({ natureza: valor })}
      />
      <ListaDeFiltro
        faceta={porEixo.get("situacao_proposta")}
        valorAtual={filtros.situacaoProposta}
        aoEscolher={(valor) => aoTrocar({ situacaoProposta: valor })}
      />
      <ListaDeFiltro
        faceta={porEixo.get("situacao_convenio")}
        valorAtual={filtros.situacaoConvenio}
        aoEscolher={(valor) => aoTrocar({ situacaoConvenio: valor })}
      />
      {facetas.length === 0 && (
        <p className="emendas-busca__sem-faceta">
          As contagens por filtro não puderam ser carregadas. Os filtros
          continuam funcionando — só não mostram quantos resultados deixariam.
        </p>
      )}
    </div>
  );
}

/**
 * Faixa de valor. Fichas, como os outros eixos pequenos, mas os limites vêm
 * da faceta e voltam como filtro sem a tela conhecê-los: assim a contagem que
 * ela promete e o recorte que ela aplica não têm como divergir.
 */
function FaixaDeValor({
  faceta,
  filtros,
  aoTrocar,
}: {
  faceta?: EixoDeFaceta;
  filtros: FiltrosBusca;
  aoTrocar: (mudanca: Partial<FiltrosBusca>) => void;
}) {
  if (!faceta) return null;
  return (
    <fieldset className="emendas-busca__eixo">
      <legend>{faceta.rotulo}</legend>
      <div className="emendas-busca__opcoes">
        {faceta.valores.map((item) => {
          const escolhido =
            (item.valor_min ?? null) === filtros.valorMin &&
            (item.valor_max ?? null) === filtros.valorMax &&
            (filtros.valorMin !== null || filtros.valorMax !== null);
          return (
            <button
              key={item.valor}
              type="button"
              className={escolhido ? "is-active" : ""}
              aria-pressed={escolhido}
              onClick={() =>
                aoTrocar(
                  escolhido
                    ? { valorMin: null, valorMax: null }
                    : {
                        valorMin: item.valor_min ?? null,
                        valorMax: item.valor_max ?? null,
                      },
                )
              }
            >
              {item.rotulo ?? item.valor}
              <small>{NUMERO.format(item.registros)}</small>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Eixo com dezenas de valores: lista rolável com busca própria.
 *
 * A busca interna existe porque 19 situações de convênio com nomes de seis
 * palavras não se percorrem de olho. A ordem é por quantidade, não
 * alfabética: quem filtra por situação quer primeiro as que têm volume.
 */
function ListaDeFiltro({
  faceta,
  valorAtual,
  aoEscolher,
}: {
  faceta?: EixoDeFaceta;
  valorAtual: string | null;
  aoEscolher: (valor: string | null) => void;
}) {
  const [procura, setProcura] = useState("");
  if (!faceta || faceta.valores.length === 0) return null;
  const normalizar = (texto: string) =>
    texto
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const alvo = normalizar(procura.trim());
  const visiveis = faceta.valores.filter(
    (item) =>
      !alvo ||
      normalizar(rotuloDeValor(faceta.eixo, item.valor, item.rotulo)).includes(alvo),
  );
  return (
    <fieldset className="emendas-busca__eixo emendas-busca__eixo--lista">
      <legend>{faceta.rotulo}</legend>
      {faceta.valores.length > 8 && (
        <input
          type="search"
          className="emendas-busca__procura-eixo"
          value={procura}
          placeholder={`Procurar em ${faceta.valores.length} valores…`}
          aria-label={`Procurar em ${faceta.rotulo}`}
          onChange={(evento) => setProcura(evento.target.value)}
        />
      )}
      <ul>
        {visiveis.map((item) => {
          const escolhido = valorAtual === item.valor;
          return (
            <li key={item.valor || "(vazio)"}>
              <button
                type="button"
                className={escolhido ? "is-active" : ""}
                aria-pressed={escolhido}
                onClick={() => aoEscolher(escolhido ? null : item.valor)}
              >
                <span>{rotuloDeValor(faceta.eixo, item.valor, item.rotulo)}</span>
                <small>{NUMERO.format(item.registros)}</small>
              </button>
            </li>
          );
        })}
        {visiveis.length === 0 && (
          <li className="emendas-busca__eixo-vazio">
            Nenhum valor com “{procura}”.
          </li>
        )}
      </ul>
    </fieldset>
  );
}

/**
 * Detalhe de uma emenda: autor, valores, e as propostas que ela rega.
 *
 * O bloco de desembolso é o que mais exige cuidado: uma emenda pode ter
 * propostas nos três estados ao mesmo tempo (o caso real do RS tem 14 com
 * desembolso, 3 sem desembolso e 1 sem convênio na MESMA emenda). Por isso o
 * cabeçalho mostra as três contagens em vez de um percentual de execução, que
 * teria de escolher um denominador e esconderia a diferença.
 */
function DetalheDaEmenda({
  chave,
  onFechar,
}: {
  chave: string;
  onFechar: () => void;
}) {
  const { detalhe, carregando, erro } = useDetalheEmenda(chave);

  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onFechar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  return (
    <div className="emendas-busca__detalhe" role="dialog" aria-label="Detalhe da emenda">
      <header>
        <div>
          <strong>
            Emenda {detalhe ? rotuloNumeroEmenda(detalhe) : "…"}
          </strong>
          <span>{chave}</span>
        </div>
        <button type="button" onClick={onFechar} aria-label="Fechar detalhe">
          <X size={16} aria-hidden />
        </button>
      </header>

      {carregando && (
        <p className="emendas-busca__carregando" role="status">
          <LoaderCircle size={14} className="spin" aria-hidden /> Carregando…
        </p>
      )}
      {erro && (
        <p className="emendas-busca__erro" role="alert">
          {erro}
        </p>
      )}

      {detalhe && (
        <>
          <dl className="emendas-busca__ficha">
            <div>
              <dt>Autor</dt>
              <dd className={detalhe.nome_parlamentar ? "" : "is-ausente"}>
                {rotuloAutor(detalhe)}
                {detalhe.tipo_parlamentar &&
                  detalhe.tipo_parlamentar !== "INDIVIDUAL" && (
                    <small> · {detalhe.tipo_parlamentar.toLowerCase()}</small>
                  )}
              </dd>
            </div>
            <div>
              <dt>Partido</dt>
              <dd>
                {rotuloPartido(detalhe.partido)}
                {detalhe.origem_do_partido === "automatico" && (
                  <small title="Atribuição automática, ainda sem revisão">
                    {" "}
                    · não revisado
                  </small>
                )}
              </dd>
            </div>
            <div>
              <dt>Ano</dt>
              <dd>
                {detalhe.primeiro_ano === detalhe.ultimo_ano
                  ? (detalhe.primeiro_ano ?? "—")
                  : `${detalhe.primeiro_ano} a ${detalhe.ultimo_ano}`}
              </dd>
            </div>
            <div>
              <dt>Destinado</dt>
              <dd className="emendas-busca__destaque">
                {moeda(detalhe.valor_destinado)}
              </dd>
            </div>
            <div>
              <dt>Desembolsado pela União</dt>
              <dd
                className={
                  paraNumero(detalhe.valor_desembolsado_uniao) === null
                    ? "is-ausente"
                    : "emendas-busca__destaque"
                }
              >
                {paraNumero(detalhe.valor_desembolsado_uniao) === null
                  ? "nenhum desembolso registrado"
                  : moeda(detalhe.valor_desembolsado_uniao)}
              </dd>
            </div>
            <div>
              <dt>Alcance</dt>
              <dd>
                {contar(detalhe.quantidade_propostas, "proposta", "propostas")} ·{" "}
                {contar(detalhe.quantidade_municipios, "município", "municípios")}
              </dd>
            </div>
          </dl>

          {/*
            As três contagens, sempre as três — inclusive quando uma delas é
            zero. Mostrar só as não-nulas faria "0 sem convênio" desaparecer
            justamente onde ele é a boa notícia.
          */}
          <ul className="emendas-busca__estados">
            <li>
              <strong>{NUMERO.format(detalhe.registros_com_desembolso)}</strong>
              <span>com desembolso registrado</span>
            </li>
            <li>
              <strong>{NUMERO.format(detalhe.registros_sem_desembolso)}</strong>
              <span>com convênio, sem desembolso registrado</span>
            </li>
            <li>
              <strong>{NUMERO.format(detalhe.registros_sem_convenio)}</strong>
              <span>sem convênio registrado</span>
            </li>
          </ul>

          <p className="emendas-busca__nota">
            A fonte registra desembolso por <strong>convênio</strong>, nunca por
            emenda.{" "}
            {detalhe.registros_rateio_estimado > 0 ? (
              <>
                Em {NUMERO.format(detalhe.registros_rateio_estimado)} das{" "}
                {NUMERO.format(detalhe.quantidade_registros)} propostas desta
                emenda há mais de uma emenda no mesmo convênio, e o valor por
                emenda é <strong>estimativa</strong> — repartição proporcional
                às emendas assinadas. Nas demais, o valor é o do próprio
                convênio.
              </>
            ) : (
              <>
                Esta emenda é a única de cada convênio em que aparece, então os
                valores são os do próprio convênio, sem repartição.
              </>
            )}
          </p>

          <table className="emendas-busca__propostas">
            <thead>
              <tr>
                <th scope="col">Proposta</th>
                <th scope="col">Município</th>
                <th scope="col">Proponente</th>
                <th scope="col">Destinado</th>
                <th scope="col">Desembolsado pela União</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {detalhe.propostas.map((proposta) => {
                const desembolso = leituraDoDesembolso(proposta);
                const marca = marcaDoRateio(proposta);
                return (
                  <tr key={proposta.registro_id}>
                    <td>{proposta.numero_proposta ?? proposta.id_proposta}</td>
                    <td>{proposta.municipio_proponente ?? "—"}</td>
                    <td title={proposta.objeto_proposta ?? ""}>
                      {proposta.nome_proponente ?? "—"}
                    </td>
                    <td className="emendas-busca__valor">
                      {moeda(proposta.valor_destinado)}
                    </td>
                    <td className="emendas-busca__valor">
                      <span
                        className={
                          desembolso.tipo === "ausencia" ? "is-ausente" : ""
                        }
                      >
                        {desembolso.texto}
                      </span>
                      {marca === "estimativa" && (
                        <small
                          className="is-estimativa"
                          title={explicacaoDoRateio(proposta) ?? undefined}
                        >
                          estimativa
                        </small>
                      )}
                    </td>
                    <td className="emendas-busca__situacao">
                      <span>{proposta.situacao_proposta ?? "—"}</span>
                      {proposta.situacao_convenio && (
                        <small>{proposta.situacao_convenio}</small>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

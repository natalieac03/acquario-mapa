import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Download,
  GitCompareArrows,
  LoaderCircle,
  Map as MapIcon,
  Search,
  Table2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CONSULTA_PROPOSTAS_VAZIA,
  type ConsultaPropostas,
  TAMANHO_DA_PAGINA_PROPOSTAS,
  useAutoriaParlamentar,
  useEvolucaoParlamentar,
  useExportacaoDePropostas,
  useMunicipiosParlamentar,
  usePropostasParlamentar,
  useResumoParlamentar,
} from "../../hooks/useEmendasPerfil";
import { downloadTextFile } from "../../utils/browser";
import { moeda, paraNumero } from "../../utils/emendasBusca";
import {
  type BlocoAutoria,
  DEFINICOES,
  type FiltrosDisponiveis,
  type MunicipioPerfil,
  type Ordenacao,
  type RecortePerfil,
  type ResumoParlamentar,
  ROTULO_METRICA,
  ROTULO_ORDENACAO,
  ROTULO_TIPO_AUTORIA,
  conclusaoDoPerfil,
  csvDasPropostas,
  nomeDoArquivoCsvPerfil,
  ordenarMunicipios,
  percentualPerfil,
  rotuloAbrangencia,
  rotuloPartidoPerfil,
  rotuloPeriodo,
  rotuloTipo,
} from "../../utils/emendasPerfil";
import { pedirPintarMapaEmendas } from "../../utils/uiBus";
import { ComparacaoParlamentares } from "./ComparacaoParlamentares";
import { Dica } from "./Dica";
import { GraficoEvolucao } from "./GraficoEvolucao";

/**
 * Perfil de UM parlamentar, qualquer um: `/emendas/parlamentar/{slug}`.
 *
 * Nenhum nome, número ou partido mora aqui. Tudo vem das rotas genéricas por
 * slug, com o MESMO recorte (período, UF, tipo de autoria, métrica) que o
 * ranking usa — e cada seção declara o que mede.
 */

const NUMERO = new Intl.NumberFormat("pt-BR");
const MOEDA_COMPACTA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

const AVISO_DO_RECORTE =
  "Os resultados representam os registros disponíveis no recorte selecionado do " +
  "Transferegov/SICONV e não necessariamente todo o universo orçamentário de " +
  "emendas destinadas ao território.";

type Props = {
  slug: string;
  recorte: RecortePerfil;
  ordenar: Ordenacao;
  filtros: FiltrosDisponiveis | null;
  aoVoltar: () => void;
  aoAbrirPerfil: (slug: string) => void;
  /** Fecha a janela depois de mandar o mapa pintar (o mapa fica embaixo). */
  aoIrParaOMapa: () => void;
};

export function PerfilParlamentar({
  slug,
  recorte,
  ordenar,
  filtros,
  aoVoltar,
  aoAbrirPerfil,
  aoIrParaOMapa,
}: Props) {
  const resumo = useResumoParlamentar(slug, recorte, ordenar);
  const [comparando, setComparando] = useState(false);

  if (resumo.carregando && !resumo.dados) {
    return (
      <p className="emendas-guia__carregando" role="status" aria-live="polite">
        <LoaderCircle size={16} className="spin" aria-hidden /> Carregando o perfil…
      </p>
    );
  }
  if (resumo.erro || !resumo.dados) {
    return (
      <section className="emendas-perfil">
        <button type="button" className="emendas-perfil__voltar" onClick={aoVoltar}>
          <ArrowLeft size={14} aria-hidden /> Voltar ao ranking geral
        </button>
        <p className="emendas-busca__erro" role="alert">
          {resumo.status === 404
            ? "Este parlamentar não existe no warehouse consultado."
            : resumo.erro ?? "Não foi possível carregar o perfil."}
        </p>
      </section>
    );
  }
  const dados = resumo.dados;

  return (
    <section className="emendas-perfil" aria-label={`Perfil de ${dados.parlamentar.nome ?? slug}`}>
      <CabecalhoDoPerfil resumo={dados} filtros={filtros} aoVoltar={aoVoltar} />

      <VisaoGeral resumo={dados} ordenar={ordenar} />

      <div className="emendas-perfil__acoes">
        <button
          type="button"
          className={`emendas-perfil__comparar${comparando ? " is-active" : ""}`}
          aria-pressed={comparando}
          onClick={() => setComparando((atual) => !atual)}
        >
          <GitCompareArrows size={14} aria-hidden /> Comparar parlamentar
        </button>
      </div>
      {comparando && (
        <ComparacaoParlamentares
          slugA={slug}
          recorte={recorte}
          ordenar={ordenar}
          aoFechar={() => setComparando(false)}
          aoAbrirPerfil={aoAbrirPerfil}
        />
      )}

      {!dados.sem_dados_no_periodo && (
        <>
          <TopMunicipios slug={slug} recorte={recorte} resumo={dados} aoIrParaOMapa={aoIrParaOMapa} />
          <Evolucao slug={slug} recorte={recorte} />
          <Propostas slug={slug} recorte={recorte} filtros={filtros} />
          <AutoriaEApoio slug={slug} recorte={recorte} />
        </>
      )}

      <ComoCalculamos resumo={dados} recorte={recorte} />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Cabeçalho
// ---------------------------------------------------------------------------

function CabecalhoDoPerfil({
  resumo,
  filtros,
  aoVoltar,
}: {
  resumo: ResumoParlamentar;
  filtros: FiltrosDisponiveis | null;
  aoVoltar: () => void;
}) {
  const { parlamentar, criterios, fonte } = resumo;
  return (
    <header className="emendas-perfil__cabecalho">
      <button type="button" className="emendas-perfil__voltar" onClick={aoVoltar}>
        <ArrowLeft size={14} aria-hidden /> Voltar ao ranking geral
      </button>
      <h3>{parlamentar.nome ?? parlamentar.slug}</h3>
      <dl className="emendas-perfil__identidade">
        <div>
          <dt>Partido</dt>
          <dd>
            {rotuloPartidoPerfil(parlamentar.partido)}
            {parlamentar.origem_do_partido === "automatico" && (
              <small title="Atribuição automática pelo cadastro do TSE, ainda sem revisão"> · não revisado</small>
            )}
          </dd>
        </div>
        <div>
          <dt>Tipo de parlamentar</dt>
          <dd>{rotuloTipo(parlamentar.tipo)}</dd>
        </div>
        <div>
          <dt>Período analisado</dt>
          <dd>
            {rotuloPeriodo(criterios, filtros?.anos)}
            {resumo.totais?.primeiro_ano && resumo.totais.ultimo_ano && (
              <small>
                {" "}
                · registros de {resumo.totais.primeiro_ano} a {resumo.totais.ultimo_ano}
              </small>
            )}
          </dd>
        </div>
        <div>
          <dt>UF do proponente</dt>
          <dd>{criterios.uf ?? parlamentar.uf ?? "—"}</dd>
        </div>
        <div>
          <dt>Fonte dos dados</dt>
          <dd>
            {fonte.sistema}
            {fonte.run_id && <small> · {fonte.run_id}</small>}
          </dd>
        </div>
        <div>
          <dt>Data de atualização</dt>
          <dd>
            {fonte.data_carga ? `carga ${fonte.data_carga}` : "carga não informada"}
            {fonte.construido_em && <small> · warehouse {fonte.construido_em.slice(0, 10)}</small>}
          </dd>
        </div>
      </dl>
    </header>
  );
}

// ---------------------------------------------------------------------------
// 1. Visão geral — os cards e a conclusão
// ---------------------------------------------------------------------------

function VisaoGeral({ resumo, ordenar }: { resumo: ResumoParlamentar; ordenar: Ordenacao }) {
  const totais = resumo.totais;
  const posicao = (item: { posicao: number; total: number } | null) =>
    item === null ? "—" : `${item.posicao}º`;
  const dePosicao = (item: { posicao: number; total: number } | null) =>
    item === null ? "sem posição no recorte" : `de ${NUMERO.format(item.total)} · por ${ROTULO_ORDENACAO[ordenar].toLowerCase()}`;
  return (
    <section className="emendas-perfil__secao">
      <h4>Visão geral</h4>
      {resumo.sem_dados_no_periodo && (
        <p className="emendas-guia__vazio">
          Nenhum registro deste parlamentar no recorte selecionado. Há registros no banco de{" "}
          {resumo.parlamentar.primeiro_ano_no_banco} a {resumo.parlamentar.ultimo_ano_no_banco}.
        </p>
      )}
      <div className="emendas-perfil__cards">
        <Card rotulo={ROTULO_METRICA.cadastrado} dica={DEFINICOES.valor_cadastrado} valor={moeda(totais?.valor_cadastrado)} destaque={resumo.criterios.metrica === "cadastrado"}
          nota={totais && totais.registros_cadastrado_invalido > 0 ? `${NUMERO.format(totais.registros_cadastrado_invalido)} registro(s) com valor cadastrado inválido, fora da soma` : undefined} />
        <Card rotulo={ROTULO_METRICA.assinado} dica={DEFINICOES.valor_assinado} valor={moeda(totais?.valor_assinado)} destaque={resumo.criterios.metrica === "assinado"} />
        <Card rotulo="Desembolso atribuído" dica={DEFINICOES.desembolso_atribuido} valor={moeda(totais?.desembolso_atribuido)}
          nota={totais ? `${NUMERO.format(totais.registros_sem_convenio)} sem convênio · ${NUMERO.format(totais.registros_sem_desembolso)} sem desembolso registrado` : undefined} />
        <Card rotulo="Percentual de execução" dica={DEFINICOES.percentual_execucao} valor={percentualPerfil(totais?.percentual_execucao)}
          nota={`sobre ${ROTULO_METRICA[resumo.criterios.metrica].toLowerCase()}`} />
        <Card rotulo="Quantidade de propostas" dica={DEFINICOES.propostas} valor={totais ? NUMERO.format(totais.propostas) : "—"} />
        <Card rotulo="Emendas identificadas" dica={DEFINICOES.emendas} valor={totais ? NUMERO.format(totais.emendas) : "—"}
          nota={totais ? `${NUMERO.format(totais.registros)} registros emenda × proposta` : undefined} />
        <Card rotulo="Municípios alcançados" dica={DEFINICOES.municipios} valor={totais ? NUMERO.format(totais.municipios) : "—"}
          nota={totais && totais.municipios_com_registro !== totais.municipios ? `${NUMERO.format(totais.municipios_com_registro)} com algum registro, incluindo não municipais` : undefined} />
        <Card rotulo="Posição no ranking geral" dica={DEFINICOES.posicao_geral} valor={posicao(resumo.posicoes.geral)} nota={dePosicao(resumo.posicoes.geral)} />
        <Card rotulo="Posição entre parlamentares individuais" dica={DEFINICOES.posicao_individuais} valor={posicao(resumo.posicoes.individuais)}
          nota={resumo.parlamentar.tipo === "INDIVIDUAL" ? dePosicao(resumo.posicoes.individuais) : "autor coletivo: não entra neste ranking"} />
      </div>
      <p className="emendas-perfil__conclusao">{conclusaoDoPerfil(resumo)}</p>
      <p className="emendas-guia__nota">
        Média do recorte ({NUMERO.format(resumo.medias.parlamentares)} autores):{" "}
        {ROTULO_METRICA[resumo.criterios.metrica].toLowerCase()} {moeda(resumo.medias.valor_base)} · percentual de execução{" "}
        {percentualPerfil(resumo.medias.percentual_execucao)} · mediana {moeda(resumo.medias.mediana_valor_base)} e{" "}
        {percentualPerfil(resumo.medias.mediana_percentual_execucao)}.
      </p>
    </section>
  );
}

function Card({
  rotulo,
  dica,
  valor,
  nota,
  destaque = false,
}: {
  rotulo: string;
  dica: string;
  valor: string;
  nota?: string;
  destaque?: boolean;
}) {
  return (
    <article className={`emendas-perfil__card${destaque ? " is-metrica" : ""}`}>
      <span>
        {rotulo} <Dica rotulo={rotulo.toLowerCase()} texto={dica} />
      </span>
      <strong>{valor}</strong>
      {nota && <small>{nota}</small>}
    </article>
  );
}

// ---------------------------------------------------------------------------
// 2. Top municípios
// ---------------------------------------------------------------------------

type Visao = "tabela" | "grafico" | "mapa";
type CriterioMunicipio = "valor" | "execucao" | "propostas" | "desembolso";

function TopMunicipios({
  slug,
  recorte,
  resumo,
  aoIrParaOMapa,
}: {
  slug: string;
  recorte: RecortePerfil;
  resumo: ResumoParlamentar;
  aoIrParaOMapa: () => void;
}) {
  const municipios = useMunicipiosParlamentar(slug, recorte);
  const [visao, setVisao] = useState<Visao>("tabela");
  const [criterio, setCriterio] = useState<CriterioMunicipio>("valor");
  const [quantos, setQuantos] = useState(15);
  const rotuloValor = ROTULO_METRICA[recorte.metrica];

  const municipais = useMemo(
    () => (municipios.dados ? ordenarMunicipios(municipios.dados.municipais, criterio) : []),
    [municipios.dados, criterio],
  );
  const teto = useMemo(
    () => Math.max(1, ...municipais.map((m) => paraNumero(m.valor_base) ?? 0)),
    [municipais],
  );

  return (
    <section className="emendas-perfil__secao">
      <h4>Top municípios</h4>
      <div className="emendas-perfil__barra">
        <div className="emendas-perfil__visoes" role="group" aria-label="Como ver os municípios">
          <button type="button" className={visao === "tabela" ? "is-active" : ""} aria-pressed={visao === "tabela"} onClick={() => setVisao("tabela")}>
            <Table2 size={14} aria-hidden /> Tabela
          </button>
          <button type="button" className={visao === "grafico" ? "is-active" : ""} aria-pressed={visao === "grafico"} onClick={() => setVisao("grafico")}>
            <BarChart3 size={14} aria-hidden /> Gráfico
          </button>
          <button type="button" className={visao === "mapa" ? "is-active" : ""} aria-pressed={visao === "mapa"} onClick={() => setVisao("mapa")}>
            <MapIcon size={14} aria-hidden /> Mapa
          </button>
        </div>
        <label className="emendas-perfil__ordenar-municipios">
          <span>Ordenar por</span>
          <select value={criterio} onChange={(evento) => setCriterio(evento.target.value as CriterioMunicipio)}>
            <option value="valor">{rotuloValor}</option>
            <option value="desembolso">Desembolso atribuído</option>
            <option value="execucao">Percentual de execução</option>
            <option value="propostas">Número de propostas</option>
          </select>
        </label>
      </div>

      {municipios.carregando && (
        <p className="emendas-guia__carregando" role="status">
          <LoaderCircle size={16} className="spin" aria-hidden /> Carregando municípios…
        </p>
      )}
      {municipios.erro && (
        <p className="emendas-busca__erro" role="alert">
          {municipios.erro}
        </p>
      )}

      {municipios.dados && (
        <>
          <p className="emendas-guia__nota">{municipios.dados.criterio}</p>

          {visao === "mapa" && (
            <div className="emendas-perfil__mapa">
              <p>
                O mapa do painel pinta os {NUMERO.format(municipais.length)} municípios com valor
                municipal deste autor, na janela de período do perfil. Registros regionais,
                estaduais e em revisão não são pintados no município-sede.
              </p>
              <button
                type="button"
                className="emendas-perfil__comparar"
                onClick={() => {
                  pedirPintarMapaEmendas({
                    parlamentar: resumo.parlamentar.nome ?? slug,
                    anoMin: recorte.anoMin,
                  });
                  aoIrParaOMapa();
                }}
              >
                <MapIcon size={14} aria-hidden /> Ver no mapa
              </button>
            </div>
          )}

          {visao === "grafico" && (
            <ol className="emendas-guia__ranking emendas-perfil__grafico">
              {municipais.slice(0, quantos).map((item) => {
                const valor = paraNumero(item.valor_base) ?? 0;
                const desembolso = paraNumero(item.desembolso_atribuido);
                return (
                  <li key={item.cod_municipio_ibge}>
                    <span className="emendas-guia__posicao">{item.posicao}</span>
                    <span className="emendas-guia__nome">
                      {item.municipio_proponente}
                      <small>IBGE {item.cod_municipio_ibge} · {NUMERO.format(item.propostas)} propostas</small>
                    </span>
                    <span className="emendas-guia__trilho" aria-hidden style={{ ["--fatia" as string]: `${(100 * valor) / teto}%` }} />
                    <span className="emendas-guia__valores">
                      <strong>{MOEDA_COMPACTA.format(valor)}</strong>
                      <small className={desembolso === null ? "is-ausente" : ""}>
                        {desembolso === null ? "sem desembolso registrado" : `${MOEDA_COMPACTA.format(desembolso)} · ${percentualPerfil(item.percentual_execucao)}`}
                      </small>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {visao === "tabela" && (
            <div className="emendas-busca__tabela-rolagem">
              <table className="emendas-perfil__tabela">
                <thead>
                  <tr>
                    <th scope="col">Posição</th>
                    <th scope="col">Município</th>
                    <th scope="col">Código IBGE</th>
                    <th scope="col" className="is-num">Propostas</th>
                    <th scope="col" className="is-num">{ROTULO_METRICA.cadastrado}</th>
                    <th scope="col" className="is-num">{ROTULO_METRICA.assinado}</th>
                    <th scope="col" className="is-num">Desembolso atribuído</th>
                    <th scope="col" className="is-num">Execução</th>
                  </tr>
                </thead>
                <tbody>
                  {municipais.slice(0, quantos).map((item) => (
                    <LinhaMunicipio key={item.cod_municipio_ibge} item={item} />
                  ))}
                  {municipais.length === 0 && (
                    <tr>
                      <td colSpan={8} className="emendas-busca__vazio">Nenhum registro municipal no recorte.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {visao !== "mapa" && municipais.length > quantos && (
            <button type="button" className="emendas-perfil__link" onClick={() => setQuantos((q) => q + 25)}>
              Mostrar mais ({NUMERO.format(municipais.length - quantos)} restantes)
            </button>
          )}

          <ForaDoRankingMunicipal outros={municipios.dados.outros} />
        </>
      )}
    </section>
  );
}

function LinhaMunicipio({ item }: { item: MunicipioPerfil }) {
  return (
    <tr>
      <td className="is-num">{item.posicao ?? "—"}</td>
      <td>{item.municipio_proponente}</td>
      <td>{item.cod_municipio_ibge}</td>
      <td className="is-num">{NUMERO.format(item.propostas)}</td>
      <td className="is-num">{moeda(item.valor_cadastrado)}</td>
      <td className="is-num">{moeda(item.valor_assinado)}</td>
      <td className="is-num">{moeda(item.desembolso_atribuido)}</td>
      <td className="is-num">
        {percentualPerfil(item.percentual_execucao)}
        {item.registros_zero_confirmado > 0 && <small title="Valor zero confirmado na fonte"> · zero confirmado</small>}
      </td>
    </tr>
  );
}

/** Sede municipal, regionais, estaduais e em revisão: visíveis, à parte. */
function ForaDoRankingMunicipal({ outros }: { outros: Record<string, MunicipioPerfil[]> }) {
  const grupos = Object.entries(outros).filter(([, lista]) => lista.length > 0);
  if (grupos.length === 0) {
    return <p className="emendas-guia__nota">Todos os registros do recorte têm proponente municipal.</p>;
  }
  return (
    <div className="emendas-perfil__fora">
      <h5>Fora do ranking municipal</h5>
      <p className="emendas-guia__nota">
        Estes registros não são atribuídos ao município onde fica a sede do proponente. Ficam
        aqui, separados por abrangência, para a soma municipal continuar falando só do município.
      </p>
      {grupos.map(([abrangencia, lista]) => (
        <details key={abrangencia} className="emendas-perfil__grupo">
          <summary>
            {rotuloAbrangencia(abrangencia)} · {NUMERO.format(lista.length)} registro(s) de sede
          </summary>
          <div className="emendas-busca__tabela-rolagem">
            <table className="emendas-perfil__tabela">
              <thead>
                <tr>
                  <th scope="col">Sede do proponente</th>
                  <th scope="col">Código IBGE</th>
                  <th scope="col">Proponente(s)</th>
                  <th scope="col" className="is-num">Propostas</th>
                  <th scope="col" className="is-num">{ROTULO_METRICA.cadastrado}</th>
                  <th scope="col" className="is-num">{ROTULO_METRICA.assinado}</th>
                  <th scope="col" className="is-num">Desembolso atribuído</th>
                  <th scope="col" className="is-num">Execução</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((item) => (
                  <tr key={`${abrangencia}-${item.cod_municipio_ibge}`}>
                    <td>{item.municipio_proponente}</td>
                    <td>{item.cod_municipio_ibge}</td>
                    <td className="emendas-perfil__proponentes">{item.proponentes ?? "—"}</td>
                    <td className="is-num">{NUMERO.format(item.propostas)}</td>
                    <td className="is-num">{moeda(item.valor_cadastrado)}</td>
                    <td className="is-num">{moeda(item.valor_assinado)}</td>
                    <td className="is-num">{moeda(item.desembolso_atribuido)}</td>
                    <td className="is-num">{percentualPerfil(item.percentual_execucao)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Evolução anual
// ---------------------------------------------------------------------------

function Evolucao({ slug, recorte }: { slug: string; recorte: RecortePerfil }) {
  const evolucao = useEvolucaoParlamentar(slug, recorte);
  return (
    <section className="emendas-perfil__secao">
      <h4>Evolução anual</h4>
      <p className="emendas-guia__lead">
        Quatro séries separadas: valor cadastrado, valor assinado, desembolso atribuído e número
        de propostas. Ligue e desligue cada uma. Anos recentes têm pouco desembolso porque o
        convênio ainda está rodando — não é fracasso.
      </p>
      {evolucao.carregando && (
        <p className="emendas-guia__carregando" role="status">
          <LoaderCircle size={16} className="spin" aria-hidden /> Carregando a série…
        </p>
      )}
      {evolucao.erro && (
        <p className="emendas-busca__erro" role="alert">{evolucao.erro}</p>
      )}
      {evolucao.dados && <GraficoEvolucao anos={evolucao.dados.anos} />}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 4. Propostas
// ---------------------------------------------------------------------------

const COLUNAS_ORDENAVEIS: { chave: string; rotulo: string; num?: boolean }[] = [
  { chave: "ano", rotulo: "Ano" },
  { chave: "municipio", rotulo: "Município" },
  { chave: "cadastrado", rotulo: ROTULO_METRICA.cadastrado, num: true },
  { chave: "assinado", rotulo: ROTULO_METRICA.assinado, num: true },
  { chave: "desembolso", rotulo: "Desembolso atribuído", num: true },
  { chave: "execucao", rotulo: "Execução", num: true },
];

function Propostas({
  slug,
  recorte,
  filtros,
}: {
  slug: string;
  recorte: RecortePerfil;
  filtros: FiltrosDisponiveis | null;
}) {
  const [consulta, setConsulta] = useState<ConsultaPropostas>(CONSULTA_PROPOSTAS_VAZIA);
  useEffect(() => setConsulta((atual) => ({ ...atual, pagina: 0 })), [recorte, slug]);
  const propostas = usePropostasParlamentar(slug, recorte, consulta);
  const exportacao = useExportacaoDePropostas();
  const resposta = propostas.dados;
  const total = resposta?.total ?? 0;
  const ultimaPagina = Math.max(0, Math.ceil(total / TAMANHO_DA_PAGINA_PROPOSTAS) - 1);

  const trocar = useCallback((mudanca: Partial<ConsultaPropostas>) => {
    setConsulta((atual) => ({ ...atual, ...mudanca, pagina: 0 }));
  }, []);
  const ordenarPor = (chave: string) =>
    setConsulta((atual) => ({
      ...atual,
      ordenar: chave,
      order: atual.ordenar === chave && atual.order === "desc" ? "asc" : "desc",
      pagina: 0,
    }));

  const exportar = async () => {
    if (!resposta) return;
    const completo = await exportacao.baixar(slug, recorte, consulta, resposta.total, resposta.teto_exportacao);
    if (!completo) return;
    downloadTextFile(csvDasPropostas(completo.items), nomeDoArquivoCsvPerfil(slug, recorte), "text/csv;charset=utf-8");
  };

  return (
    <section className="emendas-perfil__secao">
      <h4>Propostas</h4>
      <div className="emendas-perfil__filtros emendas-perfil__filtros--propostas">
        <label className="emendas-busca__campo emendas-perfil__campo">
          <Search size={15} aria-hidden />
          <input
            type="search"
            value={consulta.q}
            placeholder="Município, proponente, número da proposta, da emenda ou objeto"
            aria-label="Buscar nas propostas"
            onChange={(evento) => trocar({ q: evento.target.value })}
          />
          {propostas.carregando && <LoaderCircle size={14} className="spin" aria-hidden />}
        </label>
        <label>
          <span>Abrangência</span>
          <select value={consulta.abrangencia ?? ""} onChange={(evento) => trocar({ abrangencia: evento.target.value || null })}>
            <option value="">todas</option>
            {(filtros?.abrangencias ?? []).map((item) => (
              <option key={item} value={item}>{rotuloAbrangencia(item)}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Situação do convênio</span>
          <select value={consulta.situacaoConvenio ?? ""} onChange={(evento) => trocar({ situacaoConvenio: evento.target.value || null })}>
            <option value="">todas</option>
            {(resposta?.situacoes_convenio ?? []).map((item) => (
              <option key={item.situacao || "(sem)"} value={item.situacao}>
                {item.situacao || "sem convênio"} ({NUMERO.format(item.registros)})
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Desembolso</span>
          <select value={consulta.desembolso ?? ""} onChange={(evento) => trocar({ desembolso: evento.target.value || null })}>
            <option value="">qualquer estado</option>
            <option value="com_desembolso">com desembolso</option>
            <option value="sem_desembolso">convênio sem desembolso registrado</option>
            <option value="sem_convenio">proposta sem convênio</option>
          </select>
        </label>
        <button
          type="button"
          className="emendas-busca__exportar"
          onClick={() => void exportar()}
          disabled={!resposta || total === 0 || exportacao.exportando || total > (resposta?.teto_exportacao ?? 0)}
          title={resposta && total > resposta.teto_exportacao ? `Acima do teto de ${NUMERO.format(resposta.teto_exportacao)} linhas` : "Exportar CSV"}
        >
          <Download size={14} aria-hidden /> CSV ({NUMERO.format(total)})
        </button>
      </div>
      {exportacao.erro && <p className="emendas-busca__erro" role="alert">{exportacao.erro}</p>}
      {propostas.erro && <p className="emendas-busca__erro" role="alert">{propostas.erro}</p>}

      {resposta && (
        <>
          <div className="emendas-busca__tabela-rolagem">
            <table className="emendas-perfil__tabela emendas-perfil__propostas">
              <thead>
                <tr>
                  {COLUNAS_ORDENAVEIS.slice(0, 1).map((c) => (
                    <th key={c.chave} scope="col">
                      <button type="button" onClick={() => ordenarPor(c.chave)}>
                        {c.rotulo} {consulta.ordenar === c.chave && (consulta.order === "desc" ? <ArrowDown size={11} aria-hidden /> : <ArrowUp size={11} aria-hidden />)}
                      </button>
                    </th>
                  ))}
                  <th scope="col">Proposta</th>
                  <th scope="col">Emenda</th>
                  <th scope="col">
                    <button type="button" onClick={() => ordenarPor("municipio")}>
                      Município {consulta.ordenar === "municipio" && (consulta.order === "desc" ? <ArrowDown size={11} aria-hidden /> : <ArrowUp size={11} aria-hidden />)}
                    </button>
                  </th>
                  <th scope="col">Proponente</th>
                  <th scope="col">Abrangência</th>
                  {COLUNAS_ORDENAVEIS.slice(2).map((c) => (
                    <th key={c.chave} scope="col" className="is-num">
                      <button type="button" onClick={() => ordenarPor(c.chave)}>
                        {c.rotulo} {consulta.ordenar === c.chave && (consulta.order === "desc" ? <ArrowDown size={11} aria-hidden /> : <ArrowUp size={11} aria-hidden />)}
                      </button>
                    </th>
                  ))}
                  <th scope="col">Situação do convênio</th>
                </tr>
              </thead>
              <tbody>
                {resposta.items.map((linha) => (
                  <tr key={linha.registro_id}>
                    <td>{linha.ano_emenda ?? "—"}</td>
                    <td>
                      {linha.numero_proposta ?? "—"}
                      <small>{linha.id_proposta}</small>
                    </td>
                    <td>
                      {linha.numero_emenda ?? "—"}
                      {linha.impositiva && <small>impositiva</small>}
                    </td>
                    <td>
                      {linha.municipio_proponente ?? "—"}
                      <small>{linha.cod_municipio_ibge}</small>
                    </td>
                    <td className="emendas-perfil__proponentes">{linha.nome_proponente ?? "—"}</td>
                    <td>{rotuloAbrangencia(linha.abrangencia_territorial)}</td>
                    <td className="is-num">{linha.valor_cadastrado_invalido ? <span className="is-ausente" title="Valor cadastrado invalidado na limpeza">inválido</span> : moeda(linha.valor_cadastrado)}</td>
                    <td className="is-num">
                      {moeda(linha.valor_assinado)}
                      {linha.valor_zero_confirmado && <small>zero confirmado</small>}
                    </td>
                    <td className="is-num">
                      {linha.desembolso_atribuido === null ? (
                        <span className="is-ausente">{linha.estado_desembolso === "sem_convenio" ? "sem convênio" : "sem desembolso"}</span>
                      ) : (
                        <>
                          {moeda(linha.desembolso_atribuido)}
                          {linha.rateio_estimado && <small title="Proposta com mais de uma emenda: rateio proporcional">estimado</small>}
                        </>
                      )}
                    </td>
                    <td className="is-num">{percentualPerfil(linha.percentual_execucao)}</td>
                    <td>
                      {linha.situacao_convenio ?? <span className="is-ausente">—</span>}
                      <small>{linha.situacao_proposta}</small>
                    </td>
                  </tr>
                ))}
                {resposta.items.length === 0 && (
                  <tr>
                    <td colSpan={11} className="emendas-busca__vazio">Nenhuma proposta com esses filtros.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <nav className="emendas-busca__paginacao" aria-label="Páginas das propostas">
            <button type="button" disabled={consulta.pagina === 0} onClick={() => setConsulta((a) => ({ ...a, pagina: a.pagina - 1 }))}>
              Anterior
            </button>
            <span>
              {NUMERO.format(total)} registros · página {consulta.pagina + 1} de {ultimaPagina + 1}
            </span>
            <button type="button" disabled={consulta.pagina >= ultimaPagina} onClick={() => setConsulta((a) => ({ ...a, pagina: a.pagina + 1 }))}>
              Próxima
            </button>
          </nav>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 5. Autoria e apoio
// ---------------------------------------------------------------------------

function AutoriaEApoio({ slug, recorte }: { slug: string; recorte: RecortePerfil }) {
  const autoria = useAutoriaParlamentar(slug, recorte);
  if (autoria.carregando) {
    return (
      <p className="emendas-guia__carregando" role="status">
        <LoaderCircle size={16} className="spin" aria-hidden /> Carregando autoria…
      </p>
    );
  }
  if (!autoria.dados) return null;
  const { autoria_direta, coletivas_nas_mesmas_propostas, limitacao } = autoria.dados;
  return (
    <>
      <section className="emendas-perfil__secao">
        <h4>Emendas de autoria direta</h4>
        <p className="emendas-guia__lead">
          Emendas em que este nome é o autor registrado na fonte. É o que os indicadores do topo somam.
        </p>
        <TabelaAutoria blocos={autoria_direta} metrica={recorte.metrica} vazio="Nenhuma emenda de autoria direta no recorte." />
      </section>
      <section className="emendas-perfil__secao">
        <h4>Emendas de comissão ou bancada nas mesmas propostas</h4>
        <p className="emendas-guia__lead">{limitacao}</p>
        <TabelaAutoria blocos={coletivas_nas_mesmas_propostas} metrica={recorte.metrica} comAutor vazio="Nenhuma emenda coletiva nas propostas emendadas por este parlamentar, no recorte." />
        <p className="emendas-guia__nota">
          <strong>Estas duas seções nunca são somadas.</strong> Autoria direta e emendas coletivas são
          recursos de natureza diferente; juntá-los atribuiria ao parlamentar um valor que a fonte não atribui.
        </p>
      </section>
    </>
  );
}

function TabelaAutoria({
  blocos,
  metrica,
  comAutor = false,
  vazio,
}: {
  blocos: BlocoAutoria[];
  metrica: RecortePerfil["metrica"];
  comAutor?: boolean;
  vazio: string;
}) {
  if (blocos.length === 0) return <p className="emendas-guia__vazio">{vazio}</p>;
  return (
    <div className="emendas-busca__tabela-rolagem">
      <table className="emendas-perfil__tabela">
        <thead>
          <tr>
            <th scope="col">{comAutor ? "Autor coletivo" : "Tipo"}</th>
            <th scope="col" className="is-num">Emendas</th>
            <th scope="col" className="is-num">Propostas</th>
            <th scope="col" className="is-num">Municípios</th>
            <th scope="col" className="is-num">{ROTULO_METRICA.cadastrado}</th>
            <th scope="col" className="is-num">{ROTULO_METRICA.assinado}</th>
            <th scope="col" className="is-num">Desembolso atribuído</th>
            <th scope="col" className="is-num">Execução ({ROTULO_METRICA[metrica].toLowerCase()})</th>
          </tr>
        </thead>
        <tbody>
          {blocos.map((bloco) => (
            <tr key={`${bloco.tipo_parlamentar}-${bloco.parlamentar_slug ?? ""}`}>
              <td>
                {comAutor ? bloco.nome_parlamentar ?? bloco.parlamentar_slug : rotuloTipo(bloco.tipo_parlamentar)}
                {comAutor && <small>{rotuloTipo(bloco.tipo_parlamentar)}</small>}
              </td>
              <td className="is-num">{NUMERO.format(bloco.emendas)}</td>
              <td className="is-num">{NUMERO.format(bloco.propostas)}</td>
              <td className="is-num">{NUMERO.format(bloco.municipios)}</td>
              <td className="is-num">{moeda(bloco.valor_cadastrado)}</td>
              <td className="is-num">{moeda(bloco.valor_assinado)}</td>
              <td className="is-num">{moeda(bloco.desembolso_atribuido)}</td>
              <td className="is-num">{percentualPerfil(bloco.percentual_execucao)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Como calculamos
// ---------------------------------------------------------------------------

function ComoCalculamos({ resumo, recorte }: { resumo: ResumoParlamentar; recorte: RecortePerfil }) {
  const { criterios, fonte } = resumo;
  return (
    <details className="emendas-perfil__como">
      <summary>Como calculamos</summary>
      <dl>
        <div>
          <dt>Fonte dos dados</dt>
          <dd>
            {fonte.sistema}. Warehouse {fonte.run_id ?? "não identificado"}
            {fonte.construido_em ? `, construído em ${fonte.construido_em}` : ""}.
          </dd>
        </div>
        <div>
          <dt>Período</dt>
          <dd>{rotuloPeriodo(criterios)}.</dd>
        </div>
        <div>
          <dt>Filtros ativos</dt>
          <dd>
            UF do proponente: {criterios.uf ?? "todas do recorte"} · tipo de autoria:{" "}
            {ROTULO_TIPO_AUTORIA[criterios.tipo_autoria] ?? criterios.tipo_autoria} · métrica:{" "}
            {ROTULO_METRICA[criterios.metrica]} (coluna {criterios.coluna_da_metrica}).
          </dd>
        </div>
        <div>
          <dt>Autoria e apoio</dt>
          <dd>
            Autoria direta é a emenda cujo autor registrado é este nome. A fonte não registra apoiadores
            ou solicitantes de emendas coletivas; o que se mostra como "comissão ou bancada" são emendas
            coletivas nas mesmas propostas, listadas à parte e nunca somadas à autoria.
          </dd>
        </div>
        <div>
          <dt>Valor cadastrado, valor assinado e desembolso</dt>
          <dd>
            {DEFINICOES.valor_cadastrado} {DEFINICOES.valor_assinado} {DEFINICOES.desembolso_atribuido}
          </dd>
        </div>
        <div>
          <dt>Fórmula</dt>
          <dd>
            <code>{criterios.regra_execucao}</code>. Critério de rateio: <code>{criterios.criterio_rateio}</code>.
            O denominador do rateio é a proposta inteira (todos os autores, todos os anos); só o numerador
            acompanha o recorte.
          </dd>
        </div>
        <div>
          <dt>Limitações do recorte</dt>
          <dd>
            O território é o do PROPONENTE, não o da execução. Registros com classificação territorial em
            revisão ficam fora da soma municipal. O valor cadastrado nas propostas é um campo de cadastro e
            pode ultrapassar o repasse da proposta. Quando a proposta tem mais de uma emenda, o desembolso
            por emenda é estimativa proporcional. Ausência de convênio ou de desembolso fica em branco, nunca
            em zero.
            {resumo.totais && resumo.totais.registros_rateio_estimado > 0 && (
              <> Neste perfil, {NUMERO.format(resumo.totais.registros_rateio_estimado)} de{" "}
              {NUMERO.format(resumo.totais.registros)} registros têm rateio estimado.</>
            )}
          </dd>
        </div>
        <div>
          <dt>Última atualização</dt>
          <dd>
            Carga da fonte: {fonte.data_carga ?? "não informada"}. Recorte da tela: métrica{" "}
            {recorte.metrica}.
          </dd>
        </div>
      </dl>
      <p className="emendas-perfil__aviso">{AVISO_DO_RECORTE}</p>
    </details>
  );
}

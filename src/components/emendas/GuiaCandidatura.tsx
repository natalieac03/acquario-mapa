import { LoaderCircle } from "lucide-react";
import { useMemo } from "react";
import candidatoJson from "../../data/candidato/candidata-principal.json";
import type { CandidateDataset } from "../../types/candidate";
import { CANDIDATA, FLEXAO } from "../../config/campanha";
import { usePanoramaDaCandidatura } from "../../hooks/useBuscaEmendas";
import { JANELAS, type JanelaId } from "../../hooks/useEmendas";
import { moeda, paraNumero, type EstadoDesembolso } from "../../utils/emendasBusca";
import {
  EXPLICACAO_DO_FUNIL,
  ORDEM_DO_FUNIL,
  TITULO_DO_FUNIL,
  type Panorama,
  anosImaturos,
  caminhoDoDinheiro,
  calcularConcentracao,
  contar,
  cruzarComVotacao,
  destinouMuitoFoiMal,
  municipiosSemDesembolso,
  percentual,
} from "../../utils/emendasPanorama";
import { EXPLICACAO_DESEMBOLSO_ATRIBUIDO } from "../../utils/emendasPerfil";

/**
 * Guia da candidatura: o que o mandato quer saber sobre as próprias emendas.
 *
 * Não é um painel de gráficos — é uma sequência de perguntas, na ordem em que
 * elas se fazem. A espinha é o FUNIL, e ele existe porque a estatística que
 * todo mundo cita ("67,7% de execução") esconde o achado.
 *
 * O dinheiro de uma emenda pode parar em três lugares diferentes, e só o
 * terceiro é "a União pagou pouco":
 *
 *   destinado ──┬─→ nunca virou convênio        R$ 12,42 mi (14,4%)
 *               ├─→ virou convênio, sem desembolso  R$ 14,37 mi (16,6%)
 *               └─→ teve desembolso            R$ 59,70 mi (69,0%)
 *                     └─→ desembolsado          R$ 58,58 mi = 98,1% DESSA parte
 *
 * Ou seja: onde o dinheiro começa a andar, ele anda quase inteiro. O gargalo
 * está antes — na proposta que não vira convênio e no convênio que não sai do
 * papel. Um mandato que lê "67,7%" vai cobrar o Ministério pelo pagamento;
 * lendo o funil, vai ligar para 35 prefeituras. É uma tela que muda o que se
 * faz na segunda-feira, e é para isso que ela existe.
 *
 * Por isso as DUAS taxas aparecem sempre juntas, e nenhuma delas sozinha.
 */

const NUMERO = new Intl.NumberFormat("pt-BR");
const MOEDA_COMPACTA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

const candidato = candidatoJson as unknown as CandidateDataset;

export function GuiaCandidatura({
  janela,
  aoTrocarJanela,
  aoBuscar,
}: {
  janela: JanelaId;
  aoTrocarJanela: (janela: JanelaId) => void;
  /** Abre a busca já recortada — o caminho de "quero ver essas emendas". */
  aoBuscar: (recorte: { ibgeCode?: string; desembolso?: EstadoDesembolso }) => void;
}) {
  const anoMin = JANELAS.find((item) => item.id === janela)?.anoMin ?? 2018;
  const { panorama, carregando, erro } = usePanoramaDaCandidatura(
    CANDIDATA.nomeCompleto,
    anoMin,
  );

  if (carregando) {
    return (
      <p className="emendas-guia__carregando" role="status" aria-live="polite">
        <LoaderCircle size={16} className="spin" aria-hidden />
        Carregando as emendas {FLEXAO.dela}…
      </p>
    );
  }
  if (erro) {
    return (
      <p className="emendas-busca__erro" role="alert">
        {erro}
      </p>
    );
  }
  if (!panorama) {
    return (
      <p className="emendas-guia__vazio">
        Nenhuma emenda de {CANDIDATA.nomeTratamento} no período escolhido.
      </p>
    );
  }

  return (
    <section className="emendas-guia">
      <div className="emendas-busca__janela" role="group" aria-label="Período">
        {JANELAS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={janela === item.id ? "is-active" : ""}
            aria-pressed={janela === item.id}
            onClick={() => aoTrocarJanela(item.id)}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      <Cabecalho panorama={panorama} />
      <Funil panorama={panorama} aoBuscar={aoBuscar} />
      <SeriePorAno panorama={panorama} />
      <Territorio panorama={panorama} aoBuscar={aoBuscar} />
      <ExecucaoMunicipal panorama={panorama} />
      <Paradas panorama={panorama} aoBuscar={aoBuscar} />
      <OndeMorreu panorama={panorama} />
      <Pares panorama={panorama} />
      <CruzamentoEleitoral panorama={panorama} />

      <footer className="emendas-guia__rodape">
        Fonte: Transferegov (SICONV), emendas com {CANDIDATA.nomeTratamento} como
        autor assinado. O recorte territorial é por município DO PROPONENTE, não
        pelo local de execução da obra. Desembolso é a saída do cofre federal —
        nunca "recebido" nem "aplicado" — e vem rateado pelo critério declarado
        em cada bloco.
      </footer>
    </section>
  );
}

/**
 * Topo da guia: quem é, de que período, e as SEIS medidas do mandato.
 *
 * Eram cinco números em fila, com rótulo de 0,64rem no cinza #857a74 — 4,17:1
 * sobre o branco, abaixo do mínimo de 4,5:1 para texto. Rótulo que não se lê
 * transforma card em número solto, e número solto num painel de emendas é
 * exatamente o que produz a leitura errada. Agora são cards separados, com
 * rótulo legível e o valor em corpo grande.
 *
 * A sexta medida é a execução, que faltava: destinado e desembolsado lado a
 * lado sem a razão entre eles obriga cada leitor a fazer a divisão de cabeça —
 * e a fazer errado, porque a tentação é comparar com a execução de outro
 * período.
 *
 * Partido e período vão JUNTO DO NOME, não numa linha abaixo: é a credencial
 * de quem está sendo lido, e separada dele virava legenda de rodapé.
 */
function Cabecalho({ panorama }: { panorama: Panorama }) {
  const { totais, janela, taxas } = panorama;
  const credencial = [
    panorama.parlamentar.partido ?? "sem partido no cadastro",
    janela.primeiro_ano && janela.ultimo_ano
      ? `${janela.primeiro_ano}–${janela.ultimo_ano}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <header className="emendas-guia__cabecalho">
      <h3 className="emendas-guia__titulo">
        Emendas de {CANDIDATA.nomeCompleto}
        <span className="emendas-guia__credencial">{credencial}</span>
      </h3>
      <dl className="emendas-guia__numeros">
        <div>
          <dt>Emendas assinadas</dt>
          <dd>{NUMERO.format(totais.emendas)}</dd>
        </div>
        <div>
          <dt>Propostas alcançadas</dt>
          <dd>{NUMERO.format(totais.propostas)}</dd>
        </div>
        <div>
          <dt>Municípios</dt>
          <dd>{NUMERO.format(totais.municipios)}</dd>
        </div>
        <div>
          <dt>Valor destinado</dt>
          <dd>{moeda(totais.valor_destinado)}</dd>
        </div>
        <div className="is-explicada">
          <dt>Valor desembolsado</dt>
          <dd>{moeda(totais.valor_desembolsado_uniao)}</dd>
          {/*
            A explicação fica AQUI, colada no número, e não no rodapé: quem lê
            "desembolsado" ao lado do nome de um parlamentar entende "ele
            pagou", e o rodapé chega tarde demais para desfazer isso.
          */}
          <p className="emendas-guia__cartao-nota">{EXPLICACAO_DESEMBOLSO_ATRIBUIDO}</p>
        </div>
        <div className="is-explicada">
          <dt>Execução</dt>
          <dd>{percentual(taxas.sobre_destinado_total)}</dd>
          <p className="emendas-guia__cartao-nota">
            Desembolsado ÷ destinado. Inclui o que nunca virou convênio — por
            isso o funil abaixo, que separa os três destinos do dinheiro.
          </p>
        </div>
      </dl>
    </header>
  );
}

/**
 * O funil. É o bloco que justifica a guia inteira.
 *
 * As barras são proporcionais ao valor destinado, e as três aparecem sempre —
 * inclusive quando uma delas é zero, porque "nenhuma emenda parou antes do
 * convênio" é uma informação, não uma linha a esconder.
 */
function Funil({
  panorama,
  aoBuscar,
}: {
  panorama: Panorama;
  aoBuscar: (recorte: { desembolso?: EstadoDesembolso }) => void;
}) {
  const total = paraNumero(panorama.totais.valor_destinado) ?? 0;
  const porEstado = new Map(
    panorama.funil.map((item) => [item.estado_desembolso, item]),
  );
  return (
    <section className="emendas-guia__secao">
      <h4>Onde o dinheiro parou</h4>
      <p className="emendas-guia__lead">
        Emenda assinada não é dinheiro na conta da prefeitura. Entre a
        assinatura e o desembolso há duas portas, e cada uma tem seu próprio
        jeito de emperrar.
      </p>

      {/*
        Uma linha por destino, e nela as TRÊS medidas juntas: quantas emendas,
        quanto valor e que fatia do destinado. Antes a quantidade ficava na nota
        embaixo, separada do valor a que se refere — quem batia o olho lia o
        dinheiro sem saber sobre quantas emendas ele estava espalhado.

        A cor é fixa e semântica (vermelho parou antes do convênio, amarelo
        parou no convênio, verde andou), mas NUNCA carrega o significado
        sozinha: o título de cada degrau diz em palavras o que a cor diz em
        tinta, e é o título que um leitor de tela anuncia.
      */}
      <ol className="emendas-guia__funil">
        {ORDEM_DO_FUNIL.map((estado) => {
          const item = porEstado.get(estado);
          const destinado = paraNumero(item?.valor_destinado) ?? 0;
          const fatia = total ? destinado / total : 0;
          return (
            <li key={estado} className={`is-${estado}`}>
              <button type="button" onClick={() => aoBuscar({ desembolso: estado })}>
                <span className="emendas-guia__funil-topo">
                  <span className="emendas-guia__funil-marca" aria-hidden />
                  <strong>{TITULO_DO_FUNIL[estado]}</strong>
                  <span className="emendas-guia__funil-medidas">
                    <span>
                      {item
                        ? contar(item.emendas, "emenda", "emendas")
                        : "nenhuma emenda"}
                    </span>
                    <span className="emendas-guia__funil-valor">
                      {moeda(item?.valor_destinado ?? null)}
                    </span>
                    <span>{percentual(fatia)} do destinado</span>
                  </span>
                </span>
                <span
                  className="emendas-guia__funil-trilho"
                  aria-hidden
                  style={{ ["--fatia" as string]: `${100 * fatia}%` }}
                />
                <span className="emendas-guia__funil-nota">
                  {EXPLICACAO_DO_FUNIL[estado]}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <CaminhoDoDinheiro panorama={panorama} />

      {/*
        As duas taxas, lado a lado e com o denominador escrito por extenso.
        Mostrar só a primeira faz parecer que um terço do dinheiro se perdeu no
        pagamento; mostrar só a segunda faz parecer que quase tudo foi pago.
        As duas juntas contam a história certa.
      */}
      <div className="emendas-guia__taxas">
        <article>
          <span>Desembolsado sobre TODO o destinado</span>
          <strong>{percentual(panorama.taxas.sobre_destinado_total)}</strong>
          <small>
            {moeda(panorama.totais.valor_desembolsado_uniao)} de{" "}
            {moeda(panorama.totais.valor_destinado)} — inclui o que nunca virou
            convênio.
          </small>
        </article>
        <article>
          <span>Desembolsado sobre o que teve convênio com desembolso</span>
          <strong>
            {percentual(panorama.taxas.sobre_destinado_com_desembolso)}
          </strong>
          <small>
            {moeda(panorama.totais.valor_desembolsado_uniao)} de{" "}
            {moeda(panorama.taxas.destinado_com_desembolso)} — onde o dinheiro
            começou a andar, ele andou quase inteiro.
          </small>
        </article>
      </div>
      <p className="emendas-guia__nota">
        O desembolso por emenda vem rateado na proporção das emendas assinadas
        de cada proposta — a fonte registra desembolso por convênio, nunca por
        emenda. Em {NUMERO.format(panorama.totais.registros_rateio_estimado)} dos{" "}
        {NUMERO.format(panorama.totais.registros)} registros a proposta tem mais
        de uma emenda e o valor é estimativa; nos demais é o valor do próprio
        convênio.
      </p>
    </section>
  );
}

/**
 * O caminho do dinheiro: destinado → virou convênio → desembolsado.
 *
 * O funil conta ONDE cada parcela parou; este gráfico conta QUANTO sobrou
 * depois de cada porta. São a mesma soma vista por ângulos diferentes, e a
 * segunda é a que responde "quanto ainda podia andar" — a pergunta que decide
 * para quem se telefona na segunda-feira.
 *
 * As barras dividem o mesmo denominador (o destinado), então o encurtamento de
 * uma para a outra é literalmente o que se perdeu naquela porta. Denominadores
 * diferentes dariam três barras incomparáveis com cara de comparação.
 */
function CaminhoDoDinheiro({ panorama }: { panorama: Panorama }) {
  const etapas = caminhoDoDinheiro(panorama);
  return (
    <section className="emendas-guia__caminho" aria-label="Caminho do dinheiro">
      <h5>Do assinado ao desembolsado</h5>
      <ol>
        {etapas.map((etapa) => (
          <li key={etapa.chave} className={`is-${etapa.chave}`}>
            <span className="emendas-guia__caminho-rotulo">{etapa.rotulo}</span>
            <span
              className="emendas-guia__caminho-trilho"
              aria-hidden
              style={{ ["--fatia" as string]: `${100 * (etapa.fatia ?? 0)}%` }}
            />
            <span className="emendas-guia__caminho-valor">
              <strong>{moeda(etapa.valor)}</strong>
              <span>{percentual(etapa.fatia)} do destinado</span>
            </span>
            <p className="emendas-guia__caminho-nota">{etapa.explicacao}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Série por ano. Duas barras por ano — destinado e desembolsado —, e NÃO uma
 * taxa: emenda de 2026 com pouco desembolso não é fracasso, é convênio que
 * ainda não rodou. Os anos jovens saem marcados por isso.
 */
function SeriePorAno({ panorama }: { panorama: Panorama }) {
  const jovens = anosImaturos(panorama.por_ano);
  const teto = Math.max(
    ...panorama.por_ano.map((item) => paraNumero(item.valor_destinado) ?? 0),
    1,
  );
  return (
    <section className="emendas-guia__secao">
      <h4>Ano a ano</h4>
      <p className="emendas-guia__lead">
        Destinado e desembolsado lado a lado, em valores absolutos. Sem taxa por
        ano de propósito: convênio leva anos para desembolsar, e uma taxa faria
        os anos recentes parecerem fracasso.
      </p>
      <ol className="emendas-guia__anos">
        {panorama.por_ano.map((item) => {
          const destinado = paraNumero(item.valor_destinado) ?? 0;
          const desembolsado = paraNumero(item.valor_desembolsado_uniao);
          return (
            <li key={item.ano_emenda} className={jovens.has(item.ano_emenda) ? "is-jovem" : ""}>
              <span className="emendas-guia__ano-rotulo">
                {item.ano_emenda}
                {jovens.has(item.ano_emenda) && <small>ainda maturando</small>}
              </span>
              <span className="emendas-guia__ano-barras" aria-hidden>
                <span
                  className="is-destinado"
                  style={{ ["--fatia" as string]: `${(100 * destinado) / teto}%` }}
                />
                <span
                  className="is-desembolsado"
                  style={{
                    ["--fatia" as string]: `${(100 * (desembolsado ?? 0)) / teto}%`,
                  }}
                />
              </span>
              <span className="emendas-guia__ano-valores">
                <strong>{MOEDA_COMPACTA.format(destinado)}</strong>
                <small className={desembolsado === null ? "is-ausente" : ""}>
                  {desembolsado === null
                    ? "sem desembolso registrado"
                    : MOEDA_COMPACTA.format(desembolsado)}
                </small>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Territorio({
  panorama,
  aoBuscar,
}: {
  panorama: Panorama;
  aoBuscar: (recorte: { ibgeCode?: string }) => void;
}) {
  const concentracao = useMemo(
    () => calcularConcentracao(panorama.municipios),
    [panorama.municipios],
  );
  if (!concentracao) return null;
  const teto = paraNumero(panorama.municipios[0]?.valor_destinado) ?? 1;
  return (
    <section className="emendas-guia__secao">
      <h4>Base larga ou base profunda</h4>
      <p className="emendas-guia__lead">
        Metade de tudo o que {FLEXAO.ela} destinou está em{" "}
        <strong>{concentracao.paraMetade}</strong> dos{" "}
        {concentracao.municipios} municípios alcançados; 80% está em{" "}
        <strong>{concentracao.para80}</strong>. Os dez maiores concentram{" "}
        {percentual(concentracao.fatiaDosDez)}.
      </p>
      <ol className="emendas-guia__ranking">
        {panorama.municipios.slice(0, 12).map((item, indice) => {
          const destinado = paraNumero(item.valor_destinado) ?? 0;
          const desembolsado = paraNumero(item.valor_desembolsado_uniao);
          return (
            <li key={item.cod_municipio_ibge}>
              <button
                type="button"
                onClick={() => aoBuscar({ ibgeCode: item.cod_municipio_ibge })}
              >
                <span className="emendas-guia__posicao">{indice + 1}</span>
                <span className="emendas-guia__nome">
                  {item.municipio_proponente}
                  <small>
                    {contar(item.emendas, "emenda", "emendas")} em{" "}
                    {contar(item.anos, "ano", "anos")}
                  </small>
                </span>
                <span
                  className="emendas-guia__trilho"
                  aria-hidden
                  style={{ ["--fatia" as string]: `${(100 * destinado) / teto}%` }}
                />
                <span className="emendas-guia__valores">
                  <strong>{MOEDA_COMPACTA.format(destinado)}</strong>
                  <small className={desembolsado === null ? "is-ausente" : ""}>
                    {desembolsado === null
                      ? "sem desembolso"
                      : `${MOEDA_COMPACTA.format(desembolsado)} desembolsados`}
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Taxa de execução por município — com o critério DECIDIDO e escrito.
 *
 * O bloqueio anterior era real: a mart geral não distingue "destinado ao
 * município" de "destinado a uma entidade estadual sediada nele", e uma razão
 * cujo numerador e denominador falam de universos diferentes não significa
 * nada. A decisão tomada aqui é recortar os DOIS lados para o mesmo conjunto —
 * só emendas ao poder público municipal — e listar à parte o que ficou fora,
 * em vez de diluí-lo na conta.
 */
function ExecucaoMunicipal({ panorama }: { panorama: Panorama }) {
  const recorte = panorama.recorte_municipal;
  return (
    <section className="emendas-guia__secao">
      <h4>Execução no grão do município</h4>
      <div className="emendas-guia__taxas">
        <article>
          <span>Destinado ao poder público municipal</span>
          <strong>{moeda(recorte.valor_destinado)}</strong>
          <small>em {NUMERO.format(recorte.municipios)} municípios</small>
        </article>
        <article>
          <span>Desembolsado pela União nesse recorte</span>
          <strong>{moeda(recorte.valor_desembolsado_uniao)}</strong>
          <small>{percentual(recorte.taxa)} do destinado municipal</small>
        </article>
      </div>
      <p className="emendas-guia__nota">
        <strong>Critério, porque sem ele o percentual não significa nada:</strong>{" "}
        numerador e denominador vêm do mesmo conjunto — só as emendas cujo
        proponente é o poder público municipal. O desembolso é rateado na
        proporção das emendas assinadas de cada proposta. O que ficou de fora
        não foi diluído na conta; está aqui:
      </p>
      <ul className="emendas-guia__fora">
        {recorte.fora_do_recorte.map((item) => (
          <li key={item.abrangencia_territorial}>
            <strong>{moeda(item.valor_destinado)}</strong>
            <span>
              {item.abrangencia_territorial === "sede_municipal"
                ? "entidades privadas sediadas em um município"
                : item.abrangencia_territorial === "estadual"
                  ? "proponentes estaduais"
                  : item.abrangencia_territorial === "regional"
                    ? "consórcios regionais"
                    : item.abrangencia_territorial}{" "}
              · {contar(item.registros, "registro", "registros")}
            </span>
          </li>
        ))}
        {recorte.fora_do_recorte.length === 0 && (
          <li>
            <span>
              Nada ficou de fora: todas as emendas do período têm proponente
              municipal.
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}

/** Os municípios parados — a lista que vira telefonema. */
function Paradas({
  panorama,
  aoBuscar,
}: {
  panorama: Panorama;
  aoBuscar: (recorte: { ibgeCode?: string }) => void;
}) {
  const parados = useMemo(
    () => municipiosSemDesembolso(panorama.municipios),
    [panorama.municipios],
  );
  if (parados.length === 0) return null;
  const total = parados.reduce(
    (soma, item) => soma + (paraNumero(item.valor_destinado) ?? 0),
    0,
  );
  return (
    <section className="emendas-guia__secao">
      <h4>Destinado, nada desembolsado</h4>
      <p className="emendas-guia__lead">
        <strong>{parados.length}</strong> municípios têm valor destinado{" "}
        {FLEXAO.dela} e <strong>nenhum</strong> desembolso registrado — juntos,{" "}
        {moeda(total)}. Não é R$ 0,00 desembolsado: é dinheiro que não chegou a
        andar, e o motivo muda a conversa.
      </p>
      <ul className="emendas-guia__parados">
        {parados.map((item) => (
          <li key={item.cod_municipio_ibge}>
            <button
              type="button"
              onClick={() => aoBuscar({ ibgeCode: item.cod_municipio_ibge })}
            >
              <span className="emendas-guia__nome">{item.municipio_proponente}</span>
              <span className={`emendas-guia__motivo is-${item.motivo}`}>
                {item.motivo === "sem_convenio"
                  ? "nunca virou convênio"
                  : item.motivo === "sem_desembolso"
                    ? "convênio parado"
                    : "convênio parado e proposta sem convênio"}
              </span>
              <span className="emendas-guia__valores">
                <strong>{MOEDA_COMPACTA.format(paraNumero(item.valor_destinado) ?? 0)}</strong>
                <small>{contar(item.emendas, "emenda", "emendas")}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Onde as propostas morreram: rejeição, impedimento, anulação. */
function OndeMorreu({ panorama }: { panorama: Panorama }) {
  const barradas = panorama.situacao_proposta.filter((item) =>
    /rejeitad|impediment/i.test(item.situacao),
  );
  const desfeitos = panorama.situacao_convenio.filter((item) =>
    /anulad|rescindid|cancelad/i.test(item.situacao),
  );
  if (barradas.length === 0 && desfeitos.length === 0) return null;
  const somar = (itens: typeof barradas) =>
    itens.reduce((soma, item) => soma + (paraNumero(item.valor_destinado) ?? 0), 0);
  return (
    <section className="emendas-guia__secao">
      <h4>Onde travou</h4>
      <div className="emendas-guia__taxas">
        {barradas.length > 0 && (
          <article>
            <span>Propostas rejeitadas ou com impedimento técnico</span>
            <strong>{moeda(somar(barradas))}</strong>
            <small>
              {contar(
                barradas.reduce((soma, item) => soma + item.registros, 0),
                "registro — não chegou a virar convênio por análise, não por falta de recurso.",
                "registros — não chegaram a virar convênio por análise, não por falta de recurso.",
              )}
            </small>
          </article>
        )}
        {desfeitos.length > 0 && (
          <article>
            <span>Convênios anulados, rescindidos ou cancelados</span>
            <strong>{moeda(somar(desfeitos))}</strong>
            <small>
              {contar(
                desfeitos.reduce((soma, item) => soma + item.registros, 0),
                "registro — foi celebrado e desfeito.",
                "registros — foram celebrados e desfeitos.",
              )}
            </small>
          </article>
        )}
      </div>
    </section>
  );
}

/**
 * Posição entre pares, POR LEGISLATURA.
 *
 * A comparação pedida era "contra a média dos deputados do RS", e ela não se
 * sustenta — a nota abaixo diz por quê, na tela, e não só no código. O que
 * está aqui é o que o dado aguenta: posição no ranking de autores individuais
 * de cada legislatura, contra a MEDIANA. Por legislatura porque, sem controlar
 * o tempo, um mandato de 16 anos aparece na frente de um de 4 só por ter
 * existido mais.
 */
function Pares({ panorama }: { panorama: Panorama }) {
  if (panorama.pares.length === 0) return null;
  return (
    <section className="emendas-guia__secao">
      <h4>Comparação com os outros autores</h4>
      <table className="emendas-guia__pares">
        <thead>
          <tr>
            <th scope="col">Legislatura</th>
            <th scope="col">Destinado {FLEXAO.dela}</th>
            <th scope="col">Mediana dos autores</th>
            <th scope="col">Posição</th>
          </tr>
        </thead>
        <tbody>
          {panorama.pares.map((item) => (
            <tr key={`${item.primeiro_ano}-${item.ultimo_ano}`}>
              <td>
                {item.primeiro_ano === item.ultimo_ano
                  ? item.primeiro_ano
                  : `${item.primeiro_ano}–${item.ultimo_ano}`}
              </td>
              <td className="emendas-guia__num">
                {moeda(item.valor_destinado)}
              </td>
              <td className="emendas-guia__num">{moeda(item.mediana)}</td>
              <td className="emendas-guia__num">
                {item.posicao === null ? (
                  <span className="is-ausente">sem emenda no período</span>
                ) : (
                  <>
                    <strong>{item.posicao}º</strong>
                    <small>de {NUMERO.format(item.autores)}</small>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="emendas-guia__nota">
        <strong>O que esta tabela não é.</strong> Não é um ranking de deputados
        federais do RS. O universo são os autores individuais de emendas a
        proponentes do estado — inclui senadores, e a identificação do cargo vem
        de um cruzamento com o cadastro do TSE que ainda não foi revisado. A
        comparação é contra a <strong>mediana</strong>, não a média: a
        distribuição é muito torta (a média é cerca de três vezes a mediana), e
        a média diria mais sobre os extremos que sobre o meio.
      </p>
    </section>
  );
}

/**
 * Cruzamento com a votação — descritivo, e a tela diz isso em voz alta.
 *
 * A tentação aqui é enorme e a conclusão é falsa: "onde destinou, votou mais".
 * A direção inversa é pelo menos tão plausível (destina-se onde já há base), e
 * as emendas cobrem 2010–2026 contra uma foto de um ano. O que vale é a
 * pergunta operacional: onde destinou muito e a votação não acompanha.
 */
function CruzamentoEleitoral({ panorama }: { panorama: Panorama }) {
  const pleito = candidato.contests
    .slice()
    .sort((a, b) => b.electionYear - a.electionYear)[0];
  const cruzamento = useMemo(
    () =>
      pleito
        ? cruzarComVotacao(
            panorama.municipios,
            pleito.municipios,
            pleito.electionYear,
          )
        : null,
    [panorama.municipios, pleito],
  );
  const descompassados = useMemo(
    () => (cruzamento ? destinouMuitoFoiMal(cruzamento) : []),
    [cruzamento],
  );
  if (!cruzamento) return null;

  const formatarPct = (valor: number | null) =>
    valor === null ? "—" : `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

  return (
    <section className="emendas-guia__secao">
      <h4>Emenda e voto, no mapa de {cruzamento.ano}</h4>
      <div className="emendas-guia__taxas">
        <article>
          <span>Municípios com emenda {FLEXAO.dela}</span>
          <strong>{formatarPct(cruzamento.comEmenda.medianaPercentual)}</strong>
          <small>
            mediana do voto {FLEXAO.dela} sobre os válidos, em{" "}
            {NUMERO.format(cruzamento.comEmenda.municipios)} municípios
          </small>
        </article>
        <article>
          <span>Municípios sem emenda {FLEXAO.dela}</span>
          <strong>{formatarPct(cruzamento.semEmenda.medianaPercentual)}</strong>
          <small>
            mediana em {NUMERO.format(cruzamento.semEmenda.municipios)} municípios
          </small>
        </article>
      </div>

      <p className="emendas-guia__nota">
        <strong>Isto é descrição, não causa.</strong> As emendas cobrem{" "}
        {panorama.janela.primeiro_ano} a {panorama.janela.ultimo_ano} e a votação
        é a foto de {cruzamento.ano}. A direção inversa é pelo menos tão
        plausível quanto a direta — um mandato destina onde já tem base. E
        município sem emenda {FLEXAO.dela} não é município desatendido: pode ter
        recebido emenda de bancada, de comissão ou de outro autor.
      </p>

      {descompassados.length > 0 && (
        <>
          <h5>Destinou entre os 40 maiores e está abaixo da própria mediana</h5>
          <ul className="emendas-guia__descompasso">
            {descompassados.map((item) => (
              <li key={item.ibge}>
                <span className="emendas-guia__nome">{item.nome}</span>
                <span className="emendas-guia__valores">
                  <strong>{MOEDA_COMPACTA.format(item.destinado)}</strong>
                  <small>
                    {formatarPct(item.percentualValidos)} ·{" "}
                    {NUMERO.format(item.votos)} votos
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

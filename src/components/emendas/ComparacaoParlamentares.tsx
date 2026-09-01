import { LoaderCircle, X } from "lucide-react";
import { useState } from "react";
import {
  useComparacaoParlamentares,
  useRankingParlamentares,
} from "../../hooks/useEmendasPerfil";
import { moeda } from "../../utils/emendasBusca";
import {
  DEFINICOES,
  type Ordenacao,
  type RecortePerfil,
  type ResumoParlamentar,
  ROTULO_METRICA,
  conclusaoDaComparacao,
  percentualPerfil,
  rotuloPartidoPerfil,
  rotuloPeriodo,
  rotuloTipo,
} from "../../utils/emendasPerfil";
import { Dica } from "./Dica";

/**
 * Comparação de dois parlamentares — UMA requisição (`/emendas/comparacao`)
 * com o MESMO recorte para os dois lados. A tela nunca monta a comparação a
 * partir de dois perfis carregados separadamente, porque aí bastaria um
 * deles mudar de filtro para os números deixarem de ser comparáveis.
 */

const NUMERO = new Intl.NumberFormat("pt-BR");

type Props = {
  slugA: string;
  recorte: RecortePerfil;
  ordenar: Ordenacao;
  aoFechar: () => void;
  aoAbrirPerfil: (slug: string) => void;
};

export function ComparacaoParlamentares({ slugA, recorte, ordenar, aoFechar, aoAbrirPerfil }: Props) {
  const [q, setQ] = useState("");
  const [slugB, setSlugB] = useState<string | null>(null);
  const candidatos = useRankingParlamentares(recorte, {
    q,
    partido: null,
    ordenar,
    order: "desc",
    pagina: 0,
    limit: 12,
  });
  const comparacao = useComparacaoParlamentares(slugA, slugB, recorte, ordenar);

  return (
    <section className="emendas-perfil__secao emendas-comparacao" aria-label="Comparar parlamentar">
      <header className="emendas-comparacao__topo">
        <h4>Comparar parlamentar</h4>
        <button type="button" onClick={aoFechar} aria-label="Fechar comparação">
          <X size={16} aria-hidden />
        </button>
      </header>

      {slugB === null && (
        <>
          <label className="emendas-busca__campo emendas-perfil__campo">
            <input
              type="search"
              value={q}
              placeholder="Buscar o segundo parlamentar pelo nome"
              aria-label="Buscar o segundo parlamentar"
              onChange={(evento) => setQ(evento.target.value)}
            />
            {candidatos.carregando && <LoaderCircle size={14} className="spin" aria-hidden />}
          </label>
          <ul className="emendas-perfil__sugestoes is-estatica" role="listbox" aria-label="Candidatos à comparação">
            {(candidatos.dados?.items ?? [])
              .filter((item) => item.parlamentar_slug !== slugA)
              .map((item) => (
                <li key={item.parlamentar_slug} role="option" aria-selected={false}>
                  <button type="button" onClick={() => setSlugB(item.parlamentar_slug)}>
                    <strong>{item.nome_parlamentar ?? item.parlamentar_slug}</strong>
                    <small>
                      {rotuloPartidoPerfil(item.partido)} · {rotuloTipo(item.tipo_parlamentar)} · {item.posicao}º
                    </small>
                  </button>
                </li>
              ))}
          </ul>
        </>
      )}

      {slugB !== null && comparacao.carregando && (
        <p className="emendas-guia__carregando" role="status">
          <LoaderCircle size={16} className="spin" aria-hidden /> Comparando…
        </p>
      )}
      {comparacao.erro && (
        <p className="emendas-busca__erro" role="alert">
          {comparacao.erro}
        </p>
      )}

      {comparacao.dados && (
        <>
          <p className="emendas-perfil__conclusao">{conclusaoDaComparacao(comparacao.dados)}</p>
          <p className="emendas-guia__nota">
            Mesmo recorte para os dois: período {rotuloPeriodo(comparacao.dados.criterios)},
            UF {comparacao.dados.criterios.uf ?? "todas do recorte"}, tipo de autoria{" "}
            {comparacao.dados.criterios.tipo_autoria}, métrica{" "}
            {ROTULO_METRICA[comparacao.dados.criterios.metrica].toLowerCase()}, regra de execução
            declarada em "Como calculamos".
          </p>
          <div className="emendas-busca__tabela-rolagem">
            <table className="emendas-perfil__tabela emendas-comparacao__tabela">
              <thead>
                <tr>
                  <th scope="col">Indicador</th>
                  <Cabecalho resumo={comparacao.dados.a} aoAbrirPerfil={aoAbrirPerfil} />
                  <Cabecalho resumo={comparacao.dados.b} aoAbrirPerfil={aoAbrirPerfil} />
                </tr>
              </thead>
              <tbody>
                <Linha rotulo={ROTULO_METRICA.cadastrado} dica={DEFINICOES.valor_cadastrado} a={comparacao.dados.a} b={comparacao.dados.b} ler={(t) => moeda(t.valor_cadastrado)} />
                <Linha rotulo={ROTULO_METRICA.assinado} dica={DEFINICOES.valor_assinado} a={comparacao.dados.a} b={comparacao.dados.b} ler={(t) => moeda(t.valor_assinado)} />
                <Linha rotulo="Desembolso atribuído" dica={DEFINICOES.desembolso_atribuido} a={comparacao.dados.a} b={comparacao.dados.b} ler={(t) => moeda(t.desembolso_atribuido)} />
                <Linha rotulo="Percentual de execução" dica={DEFINICOES.percentual_execucao} a={comparacao.dados.a} b={comparacao.dados.b} ler={(t) => percentualPerfil(t.percentual_execucao)} />
                <Linha rotulo="Quantidade de propostas" dica={DEFINICOES.propostas} a={comparacao.dados.a} b={comparacao.dados.b} ler={(t) => NUMERO.format(t.propostas)} />
                <Linha rotulo="Emendas identificadas" dica={DEFINICOES.emendas} a={comparacao.dados.a} b={comparacao.dados.b} ler={(t) => NUMERO.format(t.emendas)} />
                <Linha rotulo="Municípios alcançados" dica={DEFINICOES.municipios} a={comparacao.dados.a} b={comparacao.dados.b} ler={(t) => NUMERO.format(t.municipios)} />
                <tr>
                  <th scope="row">
                    Posição no ranking geral <Dica rotulo="a posição geral" texto={DEFINICOES.posicao_geral} />
                  </th>
                  <td className="is-num">{posicao(comparacao.dados.a.posicoes.geral)}</td>
                  <td className="is-num">{posicao(comparacao.dados.b.posicoes.geral)}</td>
                </tr>
                <tr>
                  <th scope="row">
                    Posição entre individuais <Dica rotulo="a posição entre individuais" texto={DEFINICOES.posicao_individuais} />
                  </th>
                  <td className="is-num">{posicao(comparacao.dados.a.posicoes.individuais)}</td>
                  <td className="is-num">{posicao(comparacao.dados.b.posicoes.individuais)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <button type="button" className="emendas-perfil__link" onClick={() => setSlugB(null)}>
            Escolher outro parlamentar para comparar
          </button>
        </>
      )}
    </section>
  );
}

function posicao(item: { posicao: number; total: number } | null): string {
  return item === null ? "—" : `${item.posicao}º de ${NUMERO.format(item.total)}`;
}

function Cabecalho({ resumo, aoAbrirPerfil }: { resumo: ResumoParlamentar; aoAbrirPerfil: (slug: string) => void }) {
  return (
    <th scope="col">
      <button type="button" className="emendas-perfil__link" onClick={() => aoAbrirPerfil(resumo.parlamentar.slug)}>
        {resumo.parlamentar.nome ?? resumo.parlamentar.slug}
      </button>
      <small>
        {rotuloPartidoPerfil(resumo.parlamentar.partido)} · {rotuloTipo(resumo.parlamentar.tipo)}
      </small>
    </th>
  );
}

function Linha({
  rotulo,
  dica,
  a,
  b,
  ler,
}: {
  rotulo: string;
  dica: string;
  a: ResumoParlamentar;
  b: ResumoParlamentar;
  ler: (totais: NonNullable<ResumoParlamentar["totais"]>) => string;
}) {
  return (
    <tr>
      <th scope="row">
        {rotulo} <Dica rotulo={rotulo.toLowerCase()} texto={dica} />
      </th>
      <td className="is-num">{a.totais ? ler(a.totais) : "—"}</td>
      <td className="is-num">{b.totais ? ler(b.totais) : "—"}</td>
    </tr>
  );
}

import { X } from "lucide-react";
import { moeda } from "../../utils/emendasBusca";
import {
  DEFINICOES,
  EXPLICACAO_DESEMBOLSO_ATRIBUIDO,
  type ItemRanking,
  type RecortePerfil,
  ROTULO_METRICA,
  percentualPerfil,
  rotuloPartidoPerfil,
  rotuloTipo,
} from "../../utils/emendasPerfil";
import { Dica } from "./Dica";

/**
 * Comparação lado a lado dos parlamentares MARCADOS no ranking.
 *
 * Não faz requisição nenhuma, e é de propósito: as linhas comparadas são as
 * mesmas que a tabela já recebeu, no mesmo pedido e portanto no mesmo recorte.
 * Buscar de novo, um perfil por vez, abriria a porta para o que a comparação
 * existe para impedir — cada coluna medida com um filtro diferente. Por isso
 * também a seleção é zerada quando o recorte muda: linha guardada de um
 * recorte antigo é número velho com cara de número novo.
 *
 * Distinta da `ComparacaoParlamentares`, que compara DOIS perfis completos por
 * `/emendas/comparacao` (com médias, posições e fonte). Esta aqui compara N
 * pelas quatro medidas que o ranking carrega — valores, execução, propostas e
 * municípios —, que é o que se pergunta com a tabela na frente.
 */

const NUMERO = new Intl.NumberFormat("pt-BR");

type Linha = {
  chave: string;
  rotulo: string;
  dica?: string;
  numerica?: boolean;
  valor: (item: ItemRanking) => string;
};

function linhas(recorte: RecortePerfil): Linha[] {
  return [
    {
      chave: "partido",
      rotulo: "Partido",
      valor: (item) => rotuloPartidoPerfil(item.partido),
    },
    {
      chave: "tipo",
      rotulo: "Tipo",
      valor: (item) => rotuloTipo(item.tipo_parlamentar),
    },
    {
      chave: "posicao",
      rotulo: "Posição no ranking",
      dica: DEFINICOES.posicao_geral,
      numerica: true,
      valor: (item) => `${NUMERO.format(item.posicao)}º`,
    },
    {
      chave: "valor",
      rotulo: ROTULO_METRICA[recorte.metrica],
      dica:
        recorte.metrica === "assinado"
          ? DEFINICOES.valor_assinado
          : DEFINICOES.valor_cadastrado,
      numerica: true,
      valor: (item) => moeda(item.valor_base),
    },
    {
      chave: "desembolso",
      rotulo: "Desembolsado pela União",
      dica: `${DEFINICOES.desembolso_atribuido} ${EXPLICACAO_DESEMBOLSO_ATRIBUIDO}`,
      numerica: true,
      valor: (item) => moeda(item.desembolso_atribuido),
    },
    {
      chave: "execucao",
      rotulo: "Execução",
      dica: DEFINICOES.percentual_execucao,
      numerica: true,
      valor: (item) => percentualPerfil(item.percentual_execucao),
    },
    {
      chave: "propostas",
      rotulo: "Propostas",
      dica: DEFINICOES.propostas,
      numerica: true,
      valor: (item) => NUMERO.format(item.propostas),
    },
    {
      chave: "municipios",
      rotulo: "Municípios",
      dica: DEFINICOES.municipios,
      numerica: true,
      valor: (item) => NUMERO.format(item.municipios),
    },
  ];
}

export function ComparacaoSelecionados({
  itens,
  recorte,
  aoFechar,
  aoRemover,
  aoAbrirPerfil,
}: {
  /** Na ordem em que aparecem no ranking, não na ordem dos cliques. */
  itens: ItemRanking[];
  recorte: RecortePerfil;
  aoFechar: () => void;
  aoRemover: (slug: string) => void;
  aoAbrirPerfil: (slug: string) => void;
}) {
  if (itens.length < 2) {
    return (
      <section className="emendas-comparacao" aria-label="Comparar selecionados">
        <header className="emendas-comparacao__topo">
          <h4>Comparar selecionados</h4>
          <button type="button" onClick={aoFechar} aria-label="Fechar comparação">
            <X size={16} aria-hidden />
          </button>
        </header>
        <p className="emendas-guia__vazio">
          Marque ao menos dois parlamentares na tabela para comparar.
        </p>
      </section>
    );
  }

  return (
    <section className="emendas-comparacao" aria-label="Comparar selecionados">
      <header className="emendas-comparacao__topo">
        <h4>Comparar selecionados · {NUMERO.format(itens.length)} parlamentares</h4>
        <button type="button" onClick={aoFechar} aria-label="Fechar comparação">
          <X size={16} aria-hidden />
        </button>
      </header>

      <p className="emendas-guia__nota">
        As colunas vêm da mesma consulta que montou a tabela, então os quatro
        indicadores estão sob o mesmo recorte. Nada aqui é somado entre
        parlamentares — para o total do conjunto, a barra de resumo no fim da
        tabela, que deduplica proposta e município.
      </p>

      <div className="emendas-busca__tabela-rolagem">
        <table className="emendas-perfil__tabela emendas-comparacao__tabela">
          <thead>
            <tr>
              <th scope="col">Indicador</th>
              {itens.map((item) => (
                <th key={item.parlamentar_slug} scope="col">
                  <button
                    type="button"
                    className="emendas-perfil__link"
                    onClick={() => aoAbrirPerfil(item.parlamentar_slug)}
                  >
                    {item.nome_parlamentar ?? item.parlamentar_slug}
                  </button>
                  <button
                    type="button"
                    className="emendas-comparacao__remover"
                    onClick={() => aoRemover(item.parlamentar_slug)}
                    aria-label={`Tirar ${item.nome_parlamentar ?? item.parlamentar_slug} da comparação`}
                  >
                    <X size={13} aria-hidden />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas(recorte).map((linha) => (
              <tr key={linha.chave}>
                <th scope="row">
                  {linha.rotulo}
                  {linha.dica && <Dica rotulo={linha.rotulo.toLowerCase()} texto={linha.dica} />}
                </th>
                {itens.map((item) => (
                  <td
                    key={item.parlamentar_slug}
                    className={linha.numerica ? "is-num" : undefined}
                  >
                    {linha.valor(item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

import { LoaderCircle } from "lucide-react";
import { useConsolidadoParlamentares } from "../../hooks/useEmendasPerfil";
import {
  type RecortePerfil,
  fraseDaSelecao,
  resumoDaSelecao,
  rotuloPeriodo,
} from "../../utils/emendasPerfil";

/**
 * A barra de resumo do fim da tabela: um número por medida para o conjunto
 * MARCADO, sempre sob o recorte que está na tela.
 *
 * O que ela NÃO faz é somar as colunas da tabela, e é aí que estaria o erro:
 *
 * - **Contagem deduplica.** Dois parlamentares que emendaram a mesma proposta
 *   alcançaram uma proposta, não duas; idem para município. Só o warehouse sabe
 *   QUAIS são, então a conta é dele — a tabela carrega totais por linha, não as
 *   identidades.
 * - **Valor não deduplica.** Cada autor tem parcela própria na proposta e as
 *   parcelas somam. Deduplicar valor apagaria dinheiro que existe no
 *   orçamento.
 * - **Execução é razão dos totais**, nunca média dos percentuais individuais:
 *   a média daria o mesmo peso a quem destinou mil reais e a quem destinou dez
 *   milhões.
 *
 * Sem seleção a barra não inventa um total: ela diz o que fazer para tê-lo.
 * Uma fileira de zeros afirmaria ausência de emendas, e o que há é ausência de
 * escolha — são coisas diferentes, e a segunda não se escreve com zero.
 */
export function BarraDeResumo({
  slugs,
  recorte,
  teto,
}: {
  slugs: string[];
  recorte: RecortePerfil;
  teto: number;
}) {
  const consolidado = useConsolidadoParlamentares(slugs, recorte);

  if (slugs.length === 0) {
    return (
      <p className="emendas-resumo emendas-resumo--vazia">
        Marque parlamentares na primeira coluna para consolidar emendas,
        propostas, municípios, valores e execução do conjunto — até {teto} por
        vez, sempre no recorte de {rotuloPeriodo({
          ano_min: recorte.anoMin,
          ano_max: recorte.anoMax,
        })}.
      </p>
    );
  }

  if (consolidado.carregando && !consolidado.dados) {
    return (
      <p className="emendas-resumo emendas-resumo--vazia" role="status" aria-live="polite">
        <LoaderCircle size={14} className="spin" aria-hidden /> Consolidando a
        seleção…
      </p>
    );
  }

  if (consolidado.erro || !consolidado.dados) {
    return (
      <p className="emendas-busca__erro" role="alert">
        {consolidado.erro ?? "Não foi possível consolidar a seleção."}
      </p>
    );
  }

  const dados = consolidado.dados;

  return (
    <section className="emendas-resumo" aria-label="Resumo da seleção">
      {/*
        A frase existe para quem OUVE a tela: sete tiles lidos um a um viram
        uma enxurrada de números sem sujeito. Ela some visualmente porque, para
        quem vê, os tiles já dizem o mesmo — melhor arrumados.
      */}
      <p className="sr-only" aria-live="polite">
        {fraseDaSelecao(dados)}
      </p>

      <dl className="emendas-resumo__medidas">
        {resumoDaSelecao(dados).map((item) => (
          /* A explicação do desembolso é a mais longa das sete, por
             necessidade: é ela que impede a leitura "ele pagou". Numa coluna
             estreita ela empilha oito linhas e desequilibra a fileira, então o
             card vale por dois — mesmo tratamento dos cards do topo do perfil. */
          <div
            key={item.chave}
            className={item.chave === "desembolsado" ? "is-explicada" : undefined}
          >
            <dt>{item.rotulo}</dt>
            <dd>{item.valor}</dd>
            {item.nota && <p className="emendas-resumo__nota">{item.nota}</p>}
          </div>
        ))}
      </dl>

      {dados.slugs_sem_dados.length > 0 && (
        <p className="emendas-resumo__ausencia">
          Sem registro no recorte, e por isso fora da soma:{" "}
          {dados.slugs_sem_dados.join(", ")}. Ausência não entra como zero.
        </p>
      )}
    </section>
  );
}

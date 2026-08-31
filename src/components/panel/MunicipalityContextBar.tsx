import { MapPin, X } from "lucide-react";
import type { AnalysisBand } from "../../types/analysis";
import { ELECTORATE_COLORS } from "../../utils/electorate";

/**
 * Contexto do município selecionado, fixo no topo do painel.
 *
 * O PROBLEMA QUE ELA RESOLVE
 * --------------------------
 * Selecionar Anápolis no mapa e clicar em "Análise" dava a impressão de que
 * o painel tinha voltado para o estado inteiro. Não tinha: metade das abas
 * já recebia o município e mostrava um cartão dele — só que ENTERRADO
 * depois dos totais estaduais, dos filtros e do topo do ranking. A outra
 * metade (Análise, Emendas, Anúncios, Redes) nunca soube da seleção.
 *
 * Resolver aba por aba seria seis implementações do mesmo conceito, com seis
 * chances de divergir. Esta barra é UMA, renderizada pelo painel acima do
 * conteúdo de qualquer aba: toda aba herda o contexto de graça, e as que
 * ainda não sabem ler um município ao menos param de fingir que nada foi
 * selecionado.
 *
 * A leitura muda de aba para aba — em Análise é a métrica escolhida, em
 * Eleições os votos, em Emendas o valor destinado — porque o que interessa
 * saber sobre Anápolis depende do que se está olhando. Quem calcula esse
 * valor é o painel, que tem todos os modelos à mão; aqui só se exibe.
 */

export type ContextoDoMunicipio = {
  /** Rótulo do que está sendo medido na aba atual ("Eleitorado total"). */
  rotulo: string;
  /** Valor já formatado — a formatação é de cada domínio, não daqui. */
  valor: string;
  /** Posição no ranking estadual, quando a aba tiver ranking. */
  posicao?: number | null;
  /** Faixa da escala, para o ponto colorido casar com o mapa. */
  band?: AnalysisBand | null;
  /** Cor da faixa; se ausente, usa a rampa padrão do eleitorado. */
  cor?: string | null;
  /** Frase curta quando a aba não tem número para este município. */
  ausente?: string;
  /** Ressalva que acompanha o número — o que o valor sozinho não diz
   *  (ex.: parcela supramunicipal excluída, destinado sem desembolso). */
  nota?: string;
};

export function MunicipalityContextBar({
  nome,
  ibge,
  contexto,
  onLimpar,
}: {
  nome: string;
  ibge: string;
  contexto: ContextoDoMunicipio | null;
  onLimpar: () => void;
}) {
  return (
    <div className="contexto-municipio" role="status" aria-live="polite">
      <div className="contexto-municipio__identidade">
        <MapPin size={14} aria-hidden />
        <div>
          <strong>{nome}</strong>
          <span>IBGE {ibge}</span>
        </div>
      </div>

      {contexto ? (
        contexto.ausente ? (
          // Ausência declarada, nunca zero: "sem dado nesta aba" e "recebeu
          // R$ 0" são afirmações diferentes, e a segunda seria falsa.
          <p className="contexto-municipio__ausente">{contexto.ausente}</p>
        ) : (
          <div className="contexto-municipio__medida">
            <span className="contexto-municipio__rotulo">{contexto.rotulo}</span>
            <strong>
              {contexto.band !== null && contexto.band !== undefined && (
                <span
                  className="contexto-municipio__ponto"
                  style={{
                    backgroundColor:
                      contexto.cor ?? ELECTORATE_COLORS[contexto.band],
                  }}
                  aria-hidden
                />
              )}
              {contexto.valor}
            </strong>
            {contexto.posicao ? (
              <small>{contexto.posicao}º no estado</small>
            ) : null}
            {contexto.nota ? (
              <small className="contexto-municipio__nota">{contexto.nota}</small>
            ) : null}
          </div>
        )
      ) : null}

      <button
        type="button"
        className="contexto-municipio__limpar"
        onClick={onLimpar}
        title="Voltar para o estado inteiro"
      >
        <X size={13} aria-hidden />
        <span>Estado inteiro</span>
      </button>
    </div>
  );
}

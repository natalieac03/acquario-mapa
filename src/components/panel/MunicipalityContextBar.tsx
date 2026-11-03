/**
 * Contexto do município selecionado, fixo no topo do painel, acima do conteúdo de
 * qualquer aba: UMA implementação do conceito em vez de uma por aba, para nenhuma
 * aba fingir que nada foi selecionado.
 *
 * - A leitura muda de aba para aba (em Análise a métrica escolhida, em Eleições os
 *   votos, em Emendas o valor recebido). Quem calcula é o painel, que tem os modelos
 *   à mão; aqui só se exibe: o valor chega formatado (a formatação é de cada domínio),
 *   com posição no ranking estadual quando a aba tiver ranking.
 * - A faixa e a cor fazem o ponto colorido casar com o mapa; sem cor, usa a rampa
 *   padrão do eleitorado.
 * - Ausência declarada, nunca zero: `ausente` é a frase quando a aba não tem número
 *   para o município ("sem dado nesta aba" e "recebeu R$ 0" são afirmações diferentes).
 */
import { MapPin, X } from "lucide-react";
import type { AnalysisBand } from "../../types/analysis";
import { ELECTORATE_COLORS } from "../../utils/electorate";


export type ContextoDoMunicipio = {
  rotulo: string;
  valor: string;
  posicao?: number | null;
  band?: AnalysisBand | null;
  cor?: string | null;
  ausente?: string;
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

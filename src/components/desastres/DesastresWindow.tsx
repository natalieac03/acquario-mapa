/**
 * Desastres em janela de página inteira (moldura `.stats-window`, padrão de Emendas,
 * Oportunidades e Estatísticas).
 *
 * - Era uma aba espremida na coluna do painel; a página inteira dá a faixa fixa do
 *   que o mapa pinta, os quatro indicadores lado a lado e o ranking municipal inteiro.
 * - Entrada: o item Desastres do menu e da fileira de abas. O controller é o mesmo
 *   que pinta a camada do mapa: a janela não tem estado de dados próprio, então o
 *   recorte daqui e a legenda do mapa não têm como divergir.
 * - Duas colunas em tela larga: o município selecionado à esquerda (quem clicou
 *   numa cidade quer a resposta dela primeiro) e as listas do estado à direita.
 */
import { CloudLightning, LoaderCircle, X } from "lucide-react";
import { ESTADO } from "../../config/campanha";
import type { DesastresLayerController } from "../../hooks/useDesastresLayer";
import { useAnosDisponiveis, useFecharComEscape } from "./comum";
import { DesastresCards } from "./DesastresCards";
import { DesastresMethodology } from "./DesastresMethodology";
import { DesastresMunicipioDetail } from "./DesastresMunicipioDetail";
import { DesastresRanking } from "./DesastresRanking";
import { DesastresSerie } from "./DesastresSerie";
import { DesastresTipologias } from "./DesastresTipologias";
import { FiltrosDoRecorte } from "./FiltrosDoRecorte";
import { PinturaDoMapa } from "./PinturaDoMapa";

type Props = {
  controller: DesastresLayerController;
  onSelectMunicipality: (id: string) => void;
  onClose: () => void;
};

export function DesastresWindow({ controller, onSelectMunicipality, onClose }: Props) {
  const anosDisponiveis = useAnosDisponiveis(controller.serie, controller.filters.ano);
  const fecharRef = useFecharComEscape(onClose);
  const vazio = !controller.loading && !controller.error && controller.municipios.length === 0;

  return (
    <div className="stats-window desastres-janela" role="dialog" aria-modal="true" aria-labelledby="desastres-window-title" aria-busy={controller.loading}>
      <header className="stats-window__header">
        <div className="stats-window__title">
          <CloudLightning size={18} aria-hidden />
          <div>
            <h2 id="desastres-window-title">Desastres</h2>
            <span>Atlas S2ID · {ESTADO.nome}</span>
          </div>
        </div>
        <button type="button" className="stats-window__close" onClick={onClose} ref={fecharRef}>
          <X size={16} aria-hidden />
          <span>Fechar</span>
        </button>
      </header>

      <PinturaDoMapa controller={controller} />

      <div className="desastres-conteudo">
        <FiltrosDoRecorte filters={controller.filters} anosDisponiveis={anosDisponiveis} update={controller.updateFilters} />
        {controller.loading && (
          <p className="desastres-aba__estado" role="status">
            <LoaderCircle className="spin" size={16} aria-hidden /> Carregando dados…
          </p>
        )}
        {controller.error && (
          <p className="desastres-aba__erro" role="alert">
            {controller.error}
          </p>
        )}
        {vazio && <p className="desastres-aba__estado">Nenhum registro no recorte selecionado.</p>}
        <DesastresCards resumo={controller.resumo} />
        <div className="desastres-colunas">
          <div className="desastres-colunas__lado">
            <DesastresMunicipioDetail detail={controller.detail} loading={controller.detailLoading} />
            <DesastresSerie rows={controller.serie} />
            <DesastresTipologias rows={controller.tipologias} />
          </div>
          <div className="desastres-colunas__lado">
            <DesastresRanking rows={controller.municipios} onSelect={onSelectMunicipality} />
          </div>
        </div>
        <DesastresMethodology />
      </div>
    </div>
  );
}

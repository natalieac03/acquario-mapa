/**
 * Contenção de erro de render.
 *
 * Sem isto, um erro de render (ou a falha ao baixar o chunk de uma janela lazy,
 * comum depois de um deploy) desmonta a árvore inteira e deixa a tela em branco.
 * Aqui o erro fica no pedaço que falhou, com mensagem e botão de recarregar.
 * `oQue` diz o que estava carregando ("o mapa", "as estatísticas"); com
 * `janela`, o erro aparece no formato de janela sobreposta, com "Fechar".
 */
import { TriangleAlert } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  oQue: string;
  janela?: boolean;
  onFechar?: () => void;
};

type State = { erro: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { erro: null };

  static getDerivedStateFromError(erro: Error): State {
    return { erro };
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    console.error(`Falha ao exibir ${this.props.oQue}:`, erro, info.componentStack);
  }

  render() {
    if (!this.state.erro) return this.props.children;

    const { oQue, janela, onFechar } = this.props;
    return (
      <div
        className={janela ? "stats-window stats-window--loading error-boundary" : "map-message error-boundary"}
        role="alert"
      >
        <TriangleAlert size={18} aria-hidden="true" />
        <span>Não foi possível exibir {oQue}.</span>
        <span className="error-boundary-actions">
          <button type="button" onClick={() => window.location.reload()}>
            Recarregar
          </button>
          {onFechar && (
            <button type="button" onClick={onFechar}>
              Fechar
            </button>
          )}
        </span>
      </div>
    );
  }
}

/** Link para a fonte do histórico (TSE), com o total de resultados municipais. */
import { ExternalLink } from "lucide-react";
import type { VisaoDoHistorico } from "../ElectionHistoryPanel.tsx";

export function FonteDoHistorico({ visao }: { visao: VisaoDoHistorico }) {
  const { dataset } = visao;
  return (
    <>
        <a
          className="analysis-source"
          href={dataset.metadata.sourceUrl}
          target="_blank"
          rel="noreferrer"
        >
          <span>TSE · Votação por seção e candidaturas</span>
          <strong>{dataset.metadata.municipalResultCount.toLocaleString("pt-BR")} resultados municipais</strong>
          <ExternalLink size={13} />
        </a>
    </>
  );
}

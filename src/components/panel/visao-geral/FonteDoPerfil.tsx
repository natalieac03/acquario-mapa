/** Rodapé com a fonte eleitoral do perfil do município. */
import type { VisaoDoPerfil } from "../OverviewPanel.tsx";

export function FonteDoPerfil({ visao }: { visao: VisaoDoPerfil }) {
  const { metadata, socioeconomicMetadata } = visao;
  return (
    <>
        <div className="panel-source panel-source--stacked">
          <span>Fonte eleitoral: TSE · 2026 · {metadata.profileGeneratedAt}</span>
          <a href={socioeconomicMetadata.sourceUrl} target="_blank" rel="noreferrer">
            Fonte socioeconômica: IBGE · anos indicados em cada métrica
          </a>
        </div>
    </>
  );
}

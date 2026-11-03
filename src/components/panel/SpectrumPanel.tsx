/**
 * Aba Espectro: leitura ideológica do voto por município.
 * mapShapes são as geometrias do map.data, null enquanto o mapa não carregou.
 */
import { useState } from "react";
import type { MapExportShape } from "../../utils/mapExport/index.ts";
import { ExportActions } from "./ExportActions";
import { BlocosDoEstado } from "./espectro/BlocosDoEstado.tsx";
import { CabecalhoDoEspectro } from "./espectro/CabecalhoDoEspectro.tsx";
import { ComparacaoDoDeslocamento } from "./espectro/ComparacaoDoDeslocamento.tsx";
import { FaixasEmFoco } from "./espectro/FaixasEmFoco.tsx";
import { LimitesDaLeitura } from "./espectro/LimitesDaLeitura.tsx";
import { ModoDasFaixas } from "./espectro/ModoDasFaixas.tsx";
import { MunicipioSelecionado } from "./espectro/MunicipioSelecionado.tsx";
import { RankingDoEspectro } from "./espectro/RankingDoEspectro.tsx";
import { ResumoEstadual } from "./espectro/ResumoEstadual.tsx";
import { SeletorDeIndicador } from "./espectro/SeletorDeIndicador.tsx";
import { SeletorDePleito } from "./espectro/SeletorDePleito.tsx";
import { SiglasSemNota } from "./espectro/SiglasSemNota.tsx";
import { useExportacaoDoEspectro } from "./espectro/useExportacaoDoEspectro.ts";
import { montarVisao, type PropsDoEspectro } from "./espectro/visao.ts";

type SpectrumPanelProps = PropsDoEspectro & {
  mapShapes: MapExportShape[] | null;
  selectedMunicipalityId: string | null;
};

export function SpectrumPanel({ mapShapes, selectedMunicipalityId, ...props }: SpectrumPanelProps) {
  const [showAllRanking, setShowAllRanking] = useState(false);
  const [showAllUnscored, setShowAllUnscored] = useState(false);
  const visao = montarVisao(
    props,
    { showAllRanking, setShowAllRanking, showAllUnscored, setShowAllUnscored },
    selectedMunicipalityId,
  );
  const { model } = props;
  const { exportMessage, canExportImage, handleExport, handleImageExport, exportando, exportar } =
    useExportacaoDoEspectro(model, mapShapes);

  return (
    <div className="sidebar-view" role="tabpanel" id="sidebar-spectrum-panel">
      <CabecalhoDoEspectro visao={visao} />
      <SeletorDePleito visao={visao} />
      <ComparacaoDoDeslocamento visao={visao} />
      <SeletorDeIndicador visao={visao} />
      <ModoDasFaixas visao={visao} />
      <ResumoEstadual visao={visao} />
      <BlocosDoEstado visao={visao} />
      <MunicipioSelecionado visao={visao} />
      <FaixasEmFoco visao={visao} />
      <RankingDoEspectro visao={visao} />

      <ExportActions
        exportando={exportando}
        onExport={exportar}
        onCsv={handleExport}
        onImage={handleImageExport}
        csvLabel="Arquivo .csv com o índice, os blocos e a cobertura de cada município, para cruzar em outra ferramenta"
        csvDisabled={model.filteredItems.length === 0}
        imageDisabled={!canExportImage}
        imageTitle={
          canExportImage
            ? "Gera um PNG do mapa coroplético atual, com legenda e fonte"
            : "O mapa ainda não carregou: a imagem é desenhada a partir das geometrias da malha exibida"
        }
      />
      <div className="sr-only" role="status" aria-live="polite">
        {exportMessage}
      </div>

      <SiglasSemNota visao={visao} />
      <LimitesDaLeitura visao={visao} />
    </div>
  );
}

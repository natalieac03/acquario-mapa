/**
 * CSV, PNG do mapa e relatório (PDF/Excel) do recorte do espectro.
 *
 * O desenho do PNG do mapa é reaproveitado como figura do relatório. Só o PDF embute
 * imagem; a planilha é para trabalhar os números.
 */
import { useState } from "react";
import { useReportExport, type ReportFormat } from "../../../hooks/useReportExport";
import type { SpectrumModel } from "../../../types/spectrum";
import { downloadTextFile } from "../../../utils/browser";
import { canvasToReportImage } from "../../../utils/chartImage";
import { formatInteger } from "../../../utils/electorate";
import {
  buildSpectrumMapExport,
  exportMapAsPng,
  renderMapExportCanvas,
  type MapExportShape,
} from "../../../utils/mapExport/index.ts";
import { buildSpectrumReport } from "../../../utils/reportLayers/index.ts";
import { createSpectrumCsv, getSpectrumCsvFilename } from "../../../utils/spectrum/index.ts";

export function useExportacaoDoEspectro(model: SpectrumModel, mapShapes: MapExportShape[] | null) {
  const [exportMessage, setExportMessage] = useState("");

  const handleExport = () => {
    if (model.filteredItems.length === 0) return;

    downloadTextFile(
      createSpectrumCsv(model),
      getSpectrumCsvFilename(model),
      "text/csv;charset=utf-8",
    );
    setExportMessage(
      `${formatInteger(model.filteredItems.length)} municípios exportados.`,
    );
  };

  const canExportImage = mapShapes !== null && mapShapes.length > 0;
  const handleImageExport = () => {
    if (!mapShapes || mapShapes.length === 0) return;
    void exportMapAsPng(mapShapes, buildSpectrumMapExport(model)).then(
      (exported) =>
        setExportMessage(
          exported
            ? "Imagem do mapa exportada em PNG."
            : "Não foi possível gerar a imagem do mapa.",
        ),
    );
  };

  const imagensDoMapa = (formato: ReportFormat) => {
    if (formato !== "pdf" || !mapShapes || mapShapes.length === 0) return [];
    const exportData = buildSpectrumMapExport(model);
    const canvas = renderMapExportCanvas(mapShapes, exportData);
    const imagem = canvas
      ? canvasToReportImage(canvas, {
          title: "Mapa do recorte",
          caption: `${exportData.title} · ${exportData.subtitle}`,
        })
      : null;
    return imagem ? [imagem] : [];
  };

  const { exportando, exportar } = useReportExport(
    (formato) =>
      buildSpectrumReport({
        model,
        generatedAt: new Date(),
        images: imagensDoMapa(formato),
      }),
    setExportMessage,
  );

  return { exportMessage, canExportImage, handleExport, handleImageExport, exportando, exportar };
}

/**
 * CSV, PNG do mapa e relatório (Excel/PDF) da camada de locais.
 *
 * O desenho do PNG do mapa é reaproveitado como figura do relatório. Só o PDF embute
 * imagem; a planilha é para trabalhar os números.
 */
import { useState } from "react";
import { useReportExport, type ReportFormat } from "../../../hooks/useReportExport";
import type { PollingModel } from "../../../types/pollingPlaces";
import { downloadTextFile } from "../../../utils/browser";
import { canvasToReportImage } from "../../../utils/chartImage";
import { formatInteger } from "../../../utils/electorate";
import {
  buildPollingMapExport,
  exportMapAsPng,
  renderMapExportCanvas,
  type MapExportShape,
} from "../../../utils/mapExport/index.ts";
import {
  createPollingCsv,
  getPollingCsvFilename,
  getPollingUnitLabel,
} from "../../../utils/pollingPlaces/index.ts";
import { buildPollingReport } from "../../../utils/reportLayers/index.ts";

function imagensDoMapa(model: PollingModel, mapShapes: MapExportShape[] | null, formato: ReportFormat) {
  if (formato !== "pdf" || !mapShapes || mapShapes.length === 0) return [];
  const exportData = buildPollingMapExport(model);
  const canvas = renderMapExportCanvas(mapShapes, exportData);
  const imagem = canvas
    ? canvasToReportImage(canvas, {
        title: "Mapa do recorte",
        caption: `${exportData.title} · ${exportData.subtitle}`,
      })
    : null;
  return imagem ? [imagem] : [];
}

export function useExportacaoDosLocais(model: PollingModel, mapShapes: MapExportShape[] | null) {
  const [exportMessage, setExportMessage] = useState("");

  const exportarCsv = () => {
    if (model.filteredUnits.length === 0) return;
    downloadTextFile(createPollingCsv(model), getPollingCsvFilename(model), "text/csv;charset=utf-8");
    setExportMessage(
      `${formatInteger(model.filteredUnits.length)} ${getPollingUnitLabel(model.viewMode)} exportados.`,
    );
  };

  const exportarImagem = () => {
    if (!mapShapes || mapShapes.length === 0) return;
    void exportMapAsPng(mapShapes, buildPollingMapExport(model)).then((exported) =>
      setExportMessage(
        exported ? "Imagem do mapa exportada em PNG." : "Não foi possível gerar a imagem do mapa.",
      ),
    );
  };

  const relatorio = useReportExport(
    (formato) =>
      buildPollingReport({ model, generatedAt: new Date(), images: imagensDoMapa(model, mapShapes, formato) }),
    setExportMessage,
  );

  return { exportMessage, exportarCsv, exportarImagem, ...relatorio };
}

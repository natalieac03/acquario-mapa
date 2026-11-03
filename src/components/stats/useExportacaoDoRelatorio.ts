/**
 * Relatório (Excel/PDF) do RECORTE VISÍVEL da janela Estatísticas: nenhuma visão exporta
 * dados de outra; quem olha um pleito recebe aquele pleito, não a carreira inteira.
 *
 * - O relatório de um pleito não rasteriza o gráfico da tela (o PDF desenha os próprios
 *   gráficos em vetor); as demais visões levam o gráfico da tela, com o aria-label do SVG
 *   como legenda. O Excel não embute imagem: rasterizar à toa custaria segundos no clique.
 * - O filtro da tela é só DESTAQUE: define a ordem dos capítulos e quem ganha tabela de
 *   detalhe; todo indicador com dado entra no arquivo.
 * - O botão mostra o formato sendo gerado: as bibliotecas de .xlsx e .pdf vêm por import
 *   dinâmico e o primeiro clique espera a rede. O anexo municipal do PDF começa desligado
 *   e vale só para a versão completa. Falha no import ou na geração não derruba a janela.
 */
import { useRef, useState } from "react";
import type { CandidateContest, GrowthGroupId, StatsIndicatorId } from "../../types/candidate/index.ts";
import type { buildCareerOverview, buildGrowthModel } from "../../utils/candidateStats/index.ts";
import { svgToReportImage } from "../../utils/chartImage";
import { exportReportAsExcel } from "../../utils/exportExcel";
import { exportReportAsPdf } from "../../utils/exportPdf";
import type { ReportDataset } from "../../utils/reportDataset";
import type { ReportDocument, ReportImage, ReportVariant } from "../../utils/reportModel/index.ts";
import { buildContestReport, buildGrowthReport, buildTrajectoryReport } from "../../utils/reportStats/index.ts";
import type { buildTrajectory } from "../../utils/candidate";
import estilos from "./StatsWindow.module.css";
import { type FormatoExport, dataset } from "./comum.ts";

export type RecorteVisivel = {
  grupoGeral: GrowthGroupId | null;
  growth: ReturnType<typeof buildGrowthModel> | null;
  contest: CandidateContest | null;
  reportDataset: ReportDataset | null;
  indicatorId: StatsIndicatorId;
  overview: ReturnType<typeof buildCareerOverview>;
  trajectory: ReturnType<typeof buildTrajectory>;
};

function tituloDoGrafico(recorte: RecorteVisivel) {
  if (recorte.grupoGeral) return "Votos por eleição";
  return recorte.contest ? "Cruzamento com indicadores municipais" : "Trajetória completa";
}

async function imagensDaTela(conteudo: HTMLDivElement | null, recorte: RecorteVisivel) {
  const images: ReportImage[] = [];
  const graficos =
    conteudo?.querySelectorAll<SVGSVGElement>(`svg.${CSS.escape(estilos["stats-chart"])}`) ?? [];
  for (const grafico of graficos) {
    const imagem = await svgToReportImage(grafico, {
      title: tituloDoGrafico(recorte),
      caption: grafico.getAttribute("aria-label") ?? undefined,
    });
    if (imagem) images.push(imagem);
  }
  return images;
}

async function montarRelatorio(
  recorte: RecorteVisivel,
  { conteudo, comImagens, variante }: { conteudo: HTMLDivElement | null; comImagens: boolean; variante: ReportVariant },
): Promise<ReportDocument | null> {
  const generatedAt = new Date();
  const { grupoGeral, growth, contest, reportDataset } = recorte;
  const rasterizar = comImagens && !(contest && reportDataset);
  const images = rasterizar ? await imagensDaTela(conteudo, recorte) : [];
  if (grupoGeral && growth) {
    return buildGrowthReport({ dataset, grupo: grupoGeral, model: growth, generatedAt, images });
  }
  if (contest && reportDataset) {
    return buildContestReport({
      dataset,
      contest,
      reportDataset,
      activeViewFilter: { featuredIndicatorId: recorte.indicatorId },
      generatedAt,
      images,
      variante,
    });
  }
  return buildTrajectoryReport({
    dataset,
    overview: recorte.overview,
    trajectory: recorte.trajectory,
    generatedAt,
    images,
  });
}

function mensagemDeConclusao(formato: FormatoExport, gerado: boolean) {
  if (!gerado) return "Este recorte não tem nenhuma tabela com linhas para exportar.";
  if (formato === "excel") return "Pasta de trabalho .xlsx baixada.";
  return `Relatório em PDF baixado (versão ${formato === "pdfResumido" ? "resumida" : "completa"}).`;
}

export function useExportacaoDoRelatorio(recorte: RecorteVisivel) {
  const [exportMessage, setExportMessage] = useState("");
  const [exportando, setExportando] = useState<FormatoExport | null>(null);
  const [comAnexo, setComAnexo] = useState(false);
  const conteudoRef = useRef<HTMLDivElement | null>(null);

  const exportarRelatorio = async (formato: FormatoExport) => {
    if (exportando) return;
    const resumido = formato === "pdfResumido";
    setExportando(formato);
    setExportMessage(
      formato === "excel"
        ? "Gerando a pasta de trabalho…"
        : `Gerando o relatório em PDF (versão ${resumido ? "resumida" : "completa"})…`,
    );
    try {
      const relatorio = await montarRelatorio(recorte, {
        conteudo: conteudoRef.current,
        comImagens: formato !== "excel",
        variante: resumido ? "resumido" : "completo",
      });
      if (!relatorio) {
        setExportMessage("Não há dados neste recorte para exportar.");
        return;
      }
      const gerado =
        formato === "excel"
          ? await exportReportAsExcel(relatorio)
          : await exportReportAsPdf(relatorio, { incluirAnexoMunicipal: comAnexo && !resumido });
      setExportMessage(mensagemDeConclusao(formato, gerado));
    } catch {
      setExportMessage("Não foi possível gerar o arquivo. Tente novamente em instantes.");
    } finally {
      setExportando(null);
    }
  };

  return { exportMessage, setExportMessage, exportando, comAnexo, setComAnexo, conteudoRef, exportarRelatorio };
}

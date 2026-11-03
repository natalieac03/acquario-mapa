/**
 * Base dos relatórios das camadas do mapa (análise territorial, espectro, histórico
 * eleitoral e locais de votação).
 * As colunas REAPROVEITAM as dos CSVs de cada motor: mesmos campos, mesma ordem, mesma
 * regra de ausência. Aqui os cabeçalhos são por extenso e as colunas técnicas ficam
 * marcadas `pdfHidden` (continuam no Excel, saem do documento impresso). O CSV continua
 * existindo em todos esses painéis.
 */
import { CANDIDATA } from "../../config/campanha.ts";
import { ESTADO } from "../../config/estado.ts";
import { type ReportDocument, type ReportImage, createReportDocument } from "../reportModel/index.ts";

const ATRIBUICAO =
  "Elaborado com dados públicos TSE/IBGE · Malha: IBGE · Plataforma de inteligência eleitoral";

const CANDIDATURA = `${CANDIDATA.nomeCompleto} · ${CANDIDATA.partido}`;

export function base(input: {
  filenameBase: string;
  title: string;
  subtitle: string;
  scope: string;
  generatedAt: Date;
  images?: ReportImage[];
}): ReportDocument {
  return createReportDocument({
    ...input,
    candidatura: CANDIDATURA,
    estado: ESTADO.nome,
    attribution: ATRIBUICAO,
    images: input.images ?? [],
  });
}

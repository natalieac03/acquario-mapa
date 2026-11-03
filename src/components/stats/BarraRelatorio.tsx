/**
 * Barra de exportação do recorte visível: Excel e PDF (resumido e completo).
 * O CSV fica no cabeçalho de cada seção. As duas versões de PDF têm dois botões visíveis,
 * e o title de cada um diz o tamanho aproximado.
 */
import { FileSpreadsheet, FileText } from "lucide-react";
import { type FormatoExport, ROTULO_FORMATO, classe } from "./comum.ts";

export function BarraRelatorio({
  exportando,
  onExportar,
  comAnexo,
  onAlternarAnexo,
}: {
  exportando: FormatoExport | null;
  onExportar: (formato: FormatoExport) => void;
  comAnexo: boolean;
  onAlternarAnexo: (valor: boolean) => void;
}) {
  return (
    <div className={classe("stats-report-bar")}>
      <div className={classe("stats-report-bar__actions")}>
        <label className={classe("stats-report-option")}>
          <input
            type="checkbox"
            checked={comAnexo}
            onChange={(evento) => onAlternarAnexo(evento.target.checked)}
          />
          <span>
            Anexar a tabela municipal completa ao PDF
            <small>
              Só na versão completa. Desligado por padrão: a base inteira já sai
              no Excel e no CSV.
            </small>
          </span>
        </label>
        <button
          type="button"
          className={classe("stats-report-button")}
          onClick={() => onExportar("excel")}
          disabled={exportando !== null}
        >
          <FileSpreadsheet size={15} aria-hidden />
          {exportando === "excel" ? "Gerando…" : ROTULO_FORMATO.excel}
        </button>
        <button
          type="button"
          className={classe("stats-report-button stats-report-button--pdf")}
          onClick={() => onExportar("pdfResumido")}
          disabled={exportando !== null}
          title="Versão de leitura curta: leituras principais, os cruzamentos de associação mais forte e a tabela com todos os indicadores."
        >
          <FileText size={15} aria-hidden />
          {exportando === "pdfResumido" ? "Gerando…" : ROTULO_FORMATO.pdfResumido}
        </button>
        <button
          type="button"
          className={classe("stats-report-button stats-report-button--pdf")}
          onClick={() => onExportar("pdfCompleto")}
          disabled={exportando !== null}
          title="Documento inteiro: um capítulo por indicador com dado, os quatro recortes do território, os rankings e a metodologia completa."
        >
          <FileText size={15} aria-hidden />
          {exportando === "pdfCompleto" ? "Gerando…" : ROTULO_FORMATO.pdfCompleto}
        </button>
      </div>
    </div>
  );
}

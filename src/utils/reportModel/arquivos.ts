/**
 * Nomes de aba e de arquivo dos relatórios exportados.
 * - O Excel rejeita `: \ / ? * [ ]` no nome da aba e corta em 31 caracteres: a sanitização
 *   preserva a acentuação, que o Excel aceita. Os nomes de aba são únicos (o Excel não abre
 *   pasta com duas abas de mesmo nome, e o corte pode igualar títulos parecidos), com o
 *   sufixo dentro do limite.
 * - Datas e hora da geração no fuso de Brasília. A data entra no nome do arquivo para dois
 *   envios do mesmo recorte em dias diferentes não se confundirem na pasta de quem recebe.
 */
import type { ReportDocument } from "./tipos.ts";

export function sanitizeSheetName(name: string) {
  const limpo = name
    .replace(/[:\\/?*[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const cortado = limpo.slice(0, 31).trim();
  return cortado || "Dados";
}

export function resolveSheetNames(titles: string[]) {
  const usados = new Set<string>();
  return titles.map((title) => {
    const base = sanitizeSheetName(title);
    if (!usados.has(base.toLowerCase())) {
      usados.add(base.toLowerCase());
      return base;
    }
    for (let indice = 2; indice < 100; indice += 1) {
      const sufixo = ` (${indice})`;
      const candidato = `${base.slice(0, 31 - sufixo.length).trim()}${sufixo}`;
      if (!usados.has(candidato.toLowerCase())) {
        usados.add(candidato.toLowerCase());
        return candidato;
      }
    }
    return base;
  });
}

export function slugifyReport(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function formatFileDate(date: Date) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return partes;
}

export function buildReportFilename(
  doc: ReportDocument,
  extension: "xlsx" | "pdf",
) {
  const base = slugifyReport(doc.filenameBase) || "relatorio";
  return `${base}-${formatFileDate(doc.generatedAt)}.${extension}`;
}

export function formatGeneratedAt(date: Date) {
  const data = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${data} às ${hora} (horário de Brasília)`;
}

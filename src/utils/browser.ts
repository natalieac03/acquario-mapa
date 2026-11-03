/**
 * Download e área de transferência no navegador.
 * - Binários (.xlsx, .pdf) vão como Blob pronto: passar os bytes por string
 *   corromperia o arquivo (sequência UTF-8 inválida vira U+FFFD).
 * - A URL do Blob é revogada no próximo tick: revogar antes de o clique ser processado
 *   cancela o download em navegadores baseados no Chromium.
 * - Sem a API de clipboard (ex.: HTTP local), a cópia cai no execCommand("copy").
 */
export function downloadBlobFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = "text/plain;charset=utf-8",
) {
  downloadBlobFile(new Blob([content], { type: mimeType }), filename);
}

export async function copyTextToClipboard(value: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
    }
  }

  if (typeof document === "undefined") return false;

  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();

  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

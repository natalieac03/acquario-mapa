#!/usr/bin/env bash
# =============================================================================
# aplicar_campanha.sh — lê campanha.conf e reescreve os arquivos de config.
#
#   bash aplicar_campanha.sh              gera os arquivos
#   bash aplicar_campanha.sh --conferir   só verifica, não escreve (sai 1 se
#                                         alguém editou um arquivo gerado)
#
# Rode isto sempre que editar campanha.conf. Depois, `bash gerar_dados.sh`
# para baixar e processar os dados do estado/candidatura configurados.
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")"

if [[ ! -f campanha.conf ]]; then
  echo "ERRO: campanha.conf não encontrado. Rode a partir da raiz do projeto." >&2
  exit 1
fi

PYTHON="$(command -v python3.11 || command -v python3 || true)"
if [[ -z "$PYTHON" ]]; then
  echo "ERRO: python3 não encontrado." >&2
  exit 1
fi

echo "Aplicando campanha.conf..."
"$PYTHON" scripts/aplicar_campanha.py "$@"

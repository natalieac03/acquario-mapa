/**
 * Textos de aviso e de motivo do agente, e os utilitários que os compõem.
 *
 * - Trajetória indisponível tem dois motivos que não se confundem: "não tenho como
 *   consultar" (pendente) e "o dado não existe" (ausente). Cada texto nomeia o
 *   arquivo e o comando, para a resposta ser específica em vez de inventada.
 * - `plural` faz a concordância de número ("1 bairro", nunca "1 bairros").
 * - `truncar` corta o retorno no limite e SEMPRE declara em aviso quantas linhas
 *   ficaram fora: truncar é permitido, truncar em silêncio, nunca.
 */
import { ESTADO } from "../../config/estado.ts";
import { LIMITE_MAXIMO_LINHAS } from "./contrato.ts";

export const AVISO_LOCAIS_PENDENTES =
  "A camada submunicipal ainda não foi gerada: rode scripts/process_tse_sections.py com os arquivos do TSE para preencher src/data/polling/. Sem ela não existe recorte por bairro nem por local de votação.";

export const MOTIVO_TRAJETORIA_PENDENTE =
  "A trajetória da candidata ainda não foi gerada nesta instalação: " +
  "src/data/candidato/<slug>.json continua sendo o placeholder do repositório " +
  "(metadata.status \"pendente\", nenhum pleito). Rode `bash gerar_dados.sh` na " +
  "raiz do projeto para processar a votação nominal dela a partir do TSE. O " +
  "dado existe no TSE — o que falta é o processamento local.";

export const MOTIVO_TRAJETORIA_AUSENTE =
  "A trajetória da candidata não foi entregue a esta sessão do agente: o " +
  "contexto veio sem o snapshot src/data/candidato/<slug>.json. Isso é falha de " +
  "carregamento do painel, não ausência do dado no TSE.";

export const MOTIVO_HISTORICO_PENDENTE =
  "Histórico eleitoral indisponível: o snapshot do TSE (Presidente e " +
  `Governador ${ESTADO.de}) ainda não foi gerado. Rode \`bash gerar_dados.sh\` ` +
  "na raiz do projeto para baixar e processar os arquivos.";

export const MOTIVO_HISTORICO_SEM_MODELO =
  "Histórico eleitoral indisponível: o snapshot do TSE ainda não foi " +
  "gerado. Rode `bash gerar_dados.sh` na raiz do projeto.";

export function plural(quantidade: number, singular: string, plurais: string) {
  return quantidade === 1 ? singular : plurais;
}

export function truncar<T>(linhas: T[], limite: number, avisos: string[], plurais: string) {
  const teto = Math.min(limite, LIMITE_MAXIMO_LINHAS);
  if (linhas.length <= teto) return linhas;
  const fora = linhas.length - teto;
  avisos.push(
    `Retorno truncado: mostrando ${teto} de ${linhas.length} ${plurais}; ${fora} ${plural(fora, "ficou", "ficaram")} de fora. Peça um limite maior (máximo ${LIMITE_MAXIMO_LINHAS}) ou refine o recorte.`,
  );
  return linhas.slice(0, teto);
}

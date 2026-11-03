/**
 * ARQUIVO GERADO por scripts/aplicar_campanha.py a partir do campanha.conf.
 * Não edite à mão: para regerar, edite o campanha.conf e rode, na raiz,
 * python3 scripts/aplicar_campanha.py.
 *
 * Identidade da candidatura (nome, tratamento, marca, rótulo da aba, partido, gênero) e
 * as flexões de gênero prontas para a interface, as mesmas do contrato do agente. A
 * interface lê por config/campanha.ts, nunca daqui direto.
 */

export const CANDIDATA = {
  nomeCompleto: "Paulo Pimenta",
  nomeTratamento: "Pimenta",
  nomeAba: "PIMENTA",
  rotuloAba: "Pimenta",
  partido: "PT",
  genero: "M" as "F" | "M",
} as const;

export const FLEXAO = {
  ela: "ele",
  dela: "dele",
  nela: "nele",
  na: "no",
  pela: "pelo",
  aCandidata: "o candidato",
} as const;

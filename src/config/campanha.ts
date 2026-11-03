/**
 * Fachada única da campanha (escrita à mão): candidatura e estado num import só,
 * com a flexão de gênero já resolvida (cargoPorExtenso(6, ...) devolve "Deputada
 * Federal" ou "Deputado Federal"). Componente novo importa daqui; candidata.ts
 * (gerado por scripts/aplicar_campanha.py, como backend/app/candidata.py) e
 * estado.ts (não muda com a candidatura) são dados crus que só esta fachada lê.
 * - flexionar(feminino, masculino): o texto do projeto já está no feminino, então
 *   a palavra existente fica na primeira posição e o diff é trivial.
 * - CAMPANHA só tem strings prontas; rótulo novo com flexão nasce aqui.
 * - O TSE grava cargo no masculino genérico: a flexão é sempre nossa. Cargo fora
 *   do mapa repete o nome cru (melhor que inventar flexão). Os rótulos curtos
 *   cabem nas bandas de ~42px do gráfico; RESULTADOS cobre as duas grafias.
 * - foraDaVitrine: derrota não é rótulo de tela (o dado segue no JSON, CSV e
 *   backend) e aceita as duas flexões, pois o valor pode vir já formatado.
 */
import { CANDIDATA, FLEXAO } from "./candidata.ts";
import { ESTADO } from "./estado.ts";

export { CANDIDATA, FLEXAO, ESTADO };

export function flexionar(feminino: string, masculino: string): string {
  return CANDIDATA.genero === "F" ? feminino : masculino;
}

export const CAMPANHA = {
  nome: CANDIDATA.nomeCompleto,
  tratamento: CANDIDATA.nomeTratamento,
  marca: CANDIDATA.nomeAba,
  rotuloAba: CANDIDATA.rotuloAba,
  partido: CANDIDATA.partido,
  genero: CANDIDATA.genero,

  candidatura: `${CANDIDATA.nomeCompleto} · ${CANDIDATA.partido}`,

  aCandidata: FLEXAO.aCandidata,
  candidataSemArtigo: flexionar("candidata", "candidato"),

  estado: ESTADO.nome,
  uf: ESTADO.uf,
  capital: ESTADO.capital.nome,
  municipios: ESTADO.municipios,

  escopo: `${CANDIDATA.nomeCompleto} · ${ESTADO.nome}`,
} as const;

const CARGOS: Record<number, { f: string; m: string }> = {
  1: { f: "Presidente", m: "Presidente" },
  3: { f: "Governadora", m: "Governador" },
  5: { f: "Senadora", m: "Senador" },
  6: { f: "Deputada Federal", m: "Deputado Federal" },
  7: { f: "Deputada Estadual", m: "Deputado Estadual" },
  8: { f: "Deputada Distrital", m: "Deputado Distrital" },
  11: { f: "Prefeita", m: "Prefeito" },
  13: { f: "Vereadora", m: "Vereador" },
};

export function cargoPorExtenso(officeCode: number, officeName: string): string {
  const par = CARGOS[officeCode];
  return par ? flexionar(par.f, par.m) : officeName;
}

const CARGOS_CURTOS: Record<number, { f: string; m: string }> = {
  1: { f: "Pres.", m: "Pres." },
  3: { f: "Gov.", m: "Gov." },
  5: { f: "Senadora", m: "Senador" },
  6: { f: "Dep. Fed.", m: "Dep. Fed." },
  7: { f: "Dep. Est.", m: "Dep. Est." },
  8: { f: "Dep. Dist.", m: "Dep. Dist." },
  11: { f: "Prefeita", m: "Prefeito" },
  13: { f: "Vereadora", m: "Vereador" },
};

export function cargoCurto(officeCode: number, officeName: string): string {
  const par = CARGOS_CURTOS[officeCode];
  return par ? flexionar(par.f, par.m) : officeName;
}

const RESULTADOS: Record<string, { f: string; m: string }> = {
  ELEITO: { f: "Eleita", m: "Eleito" },
  "ELEITO POR QP": { f: "Eleita por QP", m: "Eleito por QP" },
  "ELEITO POR MEDIA": { f: "Eleita por média", m: "Eleito por média" },
  "ELEITO POR MÉDIA": { f: "Eleita por média", m: "Eleito por média" },
  "NAO ELEITO": { f: "Não eleita", m: "Não eleito" },
  "NÃO ELEITO": { f: "Não eleita", m: "Não eleito" },
  SUPLENTE: { f: "Suplente", m: "Suplente" },
  "2 TURNO": { f: "Foi ao 2º turno", m: "Foi ao 2º turno" },
  "2º TURNO": { f: "Foi ao 2º turno", m: "Foi ao 2º turno" },
};

export function resultadoPorExtenso(resultado: string): string {
  const chave = resultado.trim().toUpperCase();
  if (!chave) return "Sem resultado informado";
  const par = RESULTADOS[chave];
  if (par) return flexionar(par.f, par.m);
  return chave.charAt(0) + chave.slice(1).toLowerCase();
}

const RESULTADOS_CURTOS: Record<string, { f: string; m: string }> = {
  "ELEITO POR QP": { f: "Eleita QP", m: "Eleito QP" },
  "ELEITO POR MEDIA": { f: "Eleita", m: "Eleito" },
  "ELEITO POR MÉDIA": { f: "Eleita", m: "Eleito" },
  "2 TURNO": { f: "2º turno", m: "2º turno" },
  "2º TURNO": { f: "2º turno", m: "2º turno" },
};

export function resultadoCurto(resultado: string): string {
  const chave = resultado.trim().toUpperCase();
  if (!chave) return "—";
  const par = RESULTADOS_CURTOS[chave];
  return par ? flexionar(par.f, par.m) : resultadoPorExtenso(resultado);
}

const FORA_DA_VITRINE = new Set([
  "",
  "NAO ELEITO",
  "NÃO ELEITO",
  "NAO ELEITA",
  "NÃO ELEITA",
  "#NULO#",
]);

export function foraDaVitrine(resultado: string): boolean {
  return FORA_DA_VITRINE.has(resultado.trim().toUpperCase());
}

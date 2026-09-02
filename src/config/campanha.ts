/**
 * Fachada única da campanha: tudo o que a interface precisa saber sobre
 * "quem é a candidatura e qual é o estado", num import só.
 *
 * Por que existe, se `candidata.ts` e `estado.ts` já existem: porque eles são
 * dados crus. Um componente que quer escrever "Deputada Federal" precisava
 * pegar `CANDIDATA.genero`, decidir a flexão, e ter um mapa de cargos por
 * perto — e cada componente decidia isso de novo, do seu jeito. Foi assim que
 * "Eleita" e "Deputada Federal" acabaram gravados em mapa fixo dentro de
 * `utils/candidate.ts`: numa instalação masculina, a tela inteira trata o
 * candidato no feminino, e nada quebra. Nenhum teste pega, nenhum build
 * reclama.
 *
 * Este arquivo é a resposta: aqui a flexão já vem RESOLVIDA. Quem consome
 * pede o rótulo pronto (`cargoPorExtenso(6, ...)` -> "Deputada Federal" ou
 * "Deputado Federal") em vez de pedir o gênero e improvisar.
 *
 * NÃO é gerado — é escrito à mão e revisável. O que é gerado pelo
 * `aplicar_campanha.sh` são os dois arquivos que este aqui compõe:
 * `candidata.ts` (identidade + flexões básicas) e, do outro lado da fronteira,
 * `backend/app/candidata.py`. `estado.ts` é camada de estado e não muda ao
 * trocar de candidatura.
 *
 * Regra de uso: componente novo importa DAQUI. Importar `candidata.ts` direto
 * só faz sentido dentro deste arquivo.
 */

import { CANDIDATA, FLEXAO } from "./candidata.ts";
import { ESTADO } from "./estado.ts";

export { CANDIDATA, FLEXAO, ESTADO };

/**
 * Escolhe entre a forma feminina e a masculina conforme o gênero
 * configurado. É a primitiva de que tudo o mais neste arquivo depende.
 *
 * A ordem dos argumentos é (feminino, masculino) e não o contrário por um
 * motivo prático: o texto que já existe neste projeto está no feminino, então
 * migrar uma string vira `flexionar("Eleita", "Eleito")` — a palavra que já
 * estava lá continua na primeira posição, e a revisão do diff fica trivial.
 */
export function flexionar(feminino: string, masculino: string): string {
  return CANDIDATA.genero === "F" ? feminino : masculino;
}

/**
 * Iniciais do nome, para a marca circular da aba da candidatura.
 *
 * Primeira letra do primeiro nome e primeira do último — "AB" para um nome de
 * dois ou mais termos, uma letra só para um termo. Partículas ("de", "da",
 * "dos") ficam de fora: elas não são nome, e uma inicial "D" não identifica
 * ninguém.
 *
 * É o RETROCESSO da foto, não um substituto provisório dela. O campo
 * `CANDIDATA_FOTO` do campanha.conf é opcional por decisão — pré-campanha,
 * candidatura sem material aprovado, ambiente de demonstração —, e a
 * instalação sem retrato precisa de uma marca que identifique sem prometer
 * um rosto. Iniciais são o nome, escrito curto.
 *
 * A foto em si não passa por aqui: ela é asset do bundler e mora em
 * `config/fotoDaCandidatura.ts`, também gerado pelo aplicador. Esta fachada é
 * importada por testes que rodam no node puro, que não sabe importar um
 * .jpeg — pendurar o retrato nela derrubaria a suíte de identidade inteira.
 */
const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e", "di", "del", "der"]);

export function iniciaisDoNome(nome: string): string {
  const partes = nome
    .trim()
    .split(/\s+/)
    .filter((parte) => parte.length > 0 && !PARTICULAS.has(parte.toLowerCase()));
  if (partes.length === 0) return "";
  const primeira = partes[0].charAt(0);
  const ultima = partes.length > 1 ? partes[partes.length - 1].charAt(0) : "";
  return `${primeira}${ultima}`.toUpperCase();
}

/**
 * O bloco de identidade pronto para consumo direto em JSX.
 *
 * Tudo aqui é string já montada: quem consome não concatena, não decide
 * flexão, não checa gênero. Se um rótulo novo precisar de flexão, ele nasce
 * aqui e não no componente.
 */
export const CAMPANHA = {
  /** Nome completo, para títulos e prosa. */
  nome: CANDIDATA.nomeCompleto,
  /** Forma de tratamento curta, para frases dentro de cartões. */
  tratamento: CANDIDATA.nomeTratamento,
  /** Marca em caixa alta: cabeçalho, login, aba do navegador. */
  marca: CANDIDATA.nomeAba,
  /** Rótulo curto da aba do painel do mapa. */
  rotuloAba: CANDIDATA.rotuloAba,
  partido: CANDIDATA.partido,
  genero: CANDIDATA.genero,

  /** "<nome> · <partido>" — assinatura de relatório e de rodapé. */
  candidatura: `${CANDIDATA.nomeCompleto} · ${CANDIDATA.partido}`,

  /** "a candidata" / "o candidato" — para frases genéricas sem nome. */
  aCandidata: FLEXAO.aCandidata,
  /** "candidata" / "candidato" — sem artigo, para composições. */
  candidataSemArtigo: flexionar("candidata", "candidato"),
  /**
   * "Candidata" / "Candidato" — rótulo de aba e de cabeçalho.
   *
   * Substitui o sobrenome que a aba usava (`rotuloAba`): sobrenome só diz
   * quem é para quem já sabe, e obrigava a instalação nova a acertar o rótulo
   * no conf para a aba fazer sentido. O papel na tela é sempre o mesmo — é a
   * pessoa da candidatura —, então o rótulo sai do gênero configurado e
   * ninguém precisa escrevê-lo.
   */
  rotuloCandidatura: flexionar("Candidata", "Candidato"),
  /** "da candidata" / "do candidato" — para rótulo composto por extenso. */
  daCandidatura: flexionar("da candidata", "do candidato"),
  /** Iniciais do nome completo, para a marca circular. */
  iniciais: iniciaisDoNome(CANDIDATA.nomeCompleto),

  // --- Estado, repetido aqui só para o import ser um só ---------------------
  estado: ESTADO.nome,
  uf: ESTADO.uf,
  capital: ESTADO.capital.nome,
  municipios: ESTADO.municipios,

  /** "<nome> · <estado>" — subtítulo de janela. */
  escopo: `${CANDIDATA.nomeCompleto} · ${ESTADO.nome}`,
} as const;

// ---------------------------------------------------------------- cargos ----

/**
 * Cargo por extenso, flexionado. O TSE grava no masculino genérico
 * ("Deputado Federal") independentemente de quem disputou, então a flexão é
 * sempre nossa.
 *
 * Cargo fora do mapa cai no nome cru do TSE de propósito: repetir o dado é
 * melhor que inventar flexão para um cargo que ninguém previu.
 */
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

/**
 * Versão encurtada, para o pé das barras do gráfico: com 6 ou 7 pleitos cada
 * banda tem ~42px e "Dep. Estadual" colidiria com a vizinha. O nome completo
 * continua no tooltip e no dropdown.
 */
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

// ------------------------------------------------------------- resultados ---

/**
 * DS_SIT_TOT_TURNO do TSE traduzido para rótulo de interface, flexionado.
 * As chaves cobrem as duas grafias que o TSE usa (com e sem acento).
 */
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

/** Rótulos ainda mais curtos, para o pé das barras. */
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

/**
 * Resultados que a TELA não carimba. O dado continua inteiro no JSON, no CSV
 * e no backend; some só da vitrine — derrota não é rótulo de interface.
 *
 * O conjunto lista as DUAS flexões de propósito. O TSE grava no masculino
 * genérico, então em tese "NÃO ELEITA" nunca chegaria aqui — mas chega, de
 * quem já passou o valor por um formatador antes. Aceitar as duas formas
 * mantém a regra válida seja qual for o gênero da instalação, que é
 * exatamente o que costumava quebrar quando a flexão morava em mapa fixo.
 */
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

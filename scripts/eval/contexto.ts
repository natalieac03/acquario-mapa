import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { AgeStructureDataset } from "../../src/types/ageStructure.ts";
import type {
  ConsultaEmendas,
  ContextoAgente,
  RespostaEmendasApi,
} from "../../src/types/agent.ts";
import type { ElectionDataset } from "../../src/types/elections.ts";
import type { ElectorateDataset } from "../../src/types/electorate.ts";
import type { LiteracyDataset } from "../../src/types/literacy.ts";
import type { CandidateDataset } from "../../src/types/candidate.ts";
import type {
  PollingPlacesDataset,
  PollingVotesDataset,
} from "../../src/types/pollingPlaces.ts";
import type { CampaignRegistrationDataset } from "../../src/types/registrations.ts";
import type { SocioeconomicDataset } from "../../src/types/socioeconomic.ts";
import type { PartySpectrumRegistry } from "../../src/types/spectrum.ts";
import type { PartyVotesDataset } from "../../src/utils/spectrum.ts";
import { criarContextoAgente } from "../../src/utils/agentTools.ts";
import {
  parsePollingPlacesDataset,
  parsePollingVotesDataset,
} from "../../src/utils/pollingPlaces.ts";
import { STATE_UF } from "../../src/utils/state.ts";

/**
 * O MESMO contexto que o painel entrega ao motor de ferramentas, montado fora
 * do navegador.
 *
 * Existe porque a avaliação precisa exercitar as ferramentas REAIS. Um arnês
 * que chamasse consultas próprias mediria o arnês, não o produto: bastaria uma
 * divergência de arredondamento para a nota descrever uma tela que ninguém vê.
 *
 * TRÊS CARREGADORES SÃO INJETADOS AQUI, e cada um por um motivo diferente:
 *
 * 1. `carregarLocais` e `carregarVotosPorLocal` — a camada submunicipal.
 *    O carregador de produção (`utils/pollingData.ts`) usa `import.meta.glob`,
 *    que é do bundler e não existe no Node. Sem esta injeção o `import()`
 *    preguiçoso falha em silêncio e a ferramenta responde `ok: true` com zero
 *    linhas e o aviso "a camada ainda não foi gerada" — que é MENTIRA aqui: os
 *    arquivos estão no disco. Toda pergunta de bairro seria avaliada contra
 *    uma camada vazia, e a nota descreveria o arnês. A leitura usa os MESMOS
 *    parsers da interface, para não haver um segundo entendimento do arquivo.
 *
 * 2. `carregarEmendas` — o warehouse.
 *    Emenda não mora no bundle: vem da API autenticada. O adaptador de
 *    produção (`utils/emendasApi.ts`) importa `src/auth/api.ts`, que lê
 *    `import.meta.env` no topo e derruba o módulo inteiro no Node. O
 *    carregador abaixo fala com as MESMAS rotas, com os mesmos parâmetros e os
 *    mesmos tetos — a única troca é `fetch` no lugar de `apiRequest`. Nada é
 *    somado aqui: quem soma é o warehouse, como na interface.
 *
 * Sem a API de pé, `carregarEmendas` não é injetado e a ferramenta de emendas
 * responde a recusa honesta dela. A avaliação distingue esse caso de um erro
 * do modelo — ver `arnes.ts`.
 */

function raiz(relativo: string): string {
  return fileURLToPath(new URL(`../../${relativo}`, import.meta.url));
}

function lerJson<T>(relativo: string): T {
  return JSON.parse(readFileSync(raiz(relativo), "utf8")) as T;
}

function lerJsonSeExistir<T>(relativo: string): T | null {
  const caminho = raiz(relativo);
  return existsSync(caminho) ? (JSON.parse(readFileSync(caminho, "utf8")) as T) : null;
}

/** Tetos das rotas, iguais aos de `utils/emendasApi.ts`. */
const LIMITE_MUNICIPIOS = 500;
const LIMITE_PARLAMENTARES = 200;

function janela(anoMinimo: number, anoMaximo?: number): string {
  const partes = [`ano_min=${anoMinimo}`];
  if (anoMaximo !== undefined) partes.push(`ano_max=${anoMaximo}`);
  return partes.join("&");
}

export type ErroDeApi = { rota: string; status: number; corpo: string };

/**
 * Carregador de emendas contra uma API local.
 *
 * Espelha `carregarEmendasDaApi` rota a rota. Erro de rede ou status ruim
 * LANÇA, e é de propósito: engolir e devolver lista vazia transformaria "não
 * consegui perguntar" em "não há emenda" — a confusão que o contrato do
 * `CarregadorEmendas` proíbe em comentário próprio.
 */
export function criarCarregadorEmendas(baseUrl: string) {
  return async function carregarEmendas(
    consulta: ConsultaEmendas,
  ): Promise<RespostaEmendasApi> {
    const periodo = janela(consulta.anoMinimo, consulta.anoMaximo);

    const pedir = async <T>(rota: string): Promise<T> => {
      const resposta = await fetch(`${baseUrl}${rota}`);
      if (!resposta.ok) {
        const corpo = (await resposta.text()).slice(0, 200);
        throw new Error(`${rota} respondeu ${resposta.status}: ${corpo}`);
      }
      return (await resposta.json()) as T;
    };

    if (consulta.recorte === "execucao") {
      const execucao = await pedir<never>(
        `/transferegov/emendas/parlamentares/execucao?parlamentar=${encodeURIComponent(
          consulta.parlamentar,
        )}&${periodo}`,
      );
      return { recorte: "execucao", execucao };
    }

    if (consulta.recorte === "municipios") {
      const pagina = await pedir<{ items: never[]; total: number }>(
        `/transferegov/emendas/municipios?${periodo}&limit=${LIMITE_MUNICIPIOS}` +
          `&sort_by=valor&order=desc&parlamentar=${encodeURIComponent(
            consulta.parlamentar,
          )}`,
      );
      return { recorte: "municipios", municipios: pagina.items, total: pagina.total };
    }

    const pagina = await pedir<{ items: never[]; total: number }>(
      `/transferegov/emendas/parlamentares?${periodo}&limit=${LIMITE_PARLAMENTARES}`,
    );
    return { recorte: "parlamentares", parlamentares: pagina.items, total: pagina.total };
  };
}

/** Locais de votação lidos do disco, com o parser da interface. */
async function carregarLocaisDoDisco(
  uf = STATE_UF,
): Promise<PollingPlacesDataset | null> {
  const bruto = lerJsonSeExistir<unknown>(`src/data/polling/places-${uf}.json`);
  return bruto === null ? null : parsePollingPlacesDataset(bruto);
}

/** Votos por local do pleito, lidos do disco, com o parser da interface. */
async function carregarVotosDoDisco(
  idPleito: string,
): Promise<PollingVotesDataset | null> {
  if (!idPleito) return null;
  const bruto = lerJsonSeExistir<unknown>(`src/data/polling/votes-${idPleito}.json`);
  return bruto === null ? null : parsePollingVotesDataset(bruto);
}

export type OpcoesDoContexto = {
  /** Base da API local para as emendas. Ausente = ferramenta recusa, honestamente. */
  baseUrlApi?: string | null;
};

export type ContextoDaAvaliacao = {
  contexto: ContextoAgente;
  /** O que este ambiente NÃO consegue alimentar, para o relatório declarar. */
  lacunas: string[];
};

export function montarContexto(opcoes: OpcoesDoContexto = {}): ContextoDaAvaliacao {
  const lacunas: string[] = [];

  const trajetoria = lerJsonSeExistir<CandidateDataset>(
    "src/data/candidato/candidata-principal.json",
  );
  if (trajetoria === null) lacunas.push("trajetória da candidatura ausente em src/data");

  const base = criarContextoAgente({
    eleitorado: lerJson<ElectorateDataset>("src/data/electorate.json"),
    socioeconomico: lerJson<SocioeconomicDataset>("src/data/socioeconomic.json"),
    estruturaEtaria: lerJson<AgeStructureDataset>("src/data/age-structure.json"),
    alfabetizacao: lerJson<LiteracyDataset>("src/data/literacy.json"),
    eleicoes: lerJson<ElectionDataset>("src/data/election-history.json"),
    registroPartidos: lerJson<PartySpectrumRegistry>("src/data/party-spectrum.json"),
    votosPorPartido: lerJsonSeExistir<PartyVotesDataset>("src/data/party-votes.json"),
    trajetoriaCandidata: trajetoria,
    cadastros: lerJsonSeExistir<CampaignRegistrationDataset>(
      "src/data/campaign-registrations-demo.json",
    ),
    carregarLocais: carregarLocaisDoDisco,
    carregarVotosPorLocal: carregarVotosDoDisco,
    ...(opcoes.baseUrlApi
      ? { carregarEmendas: criarCarregadorEmendas(opcoes.baseUrlApi) }
      : {}),
  });

  if (!opcoes.baseUrlApi) {
    lacunas.push(
      "API local ausente: as ferramentas de emendas respondem a recusa delas " +
        "(as tarefas de emenda saem como NÃO EXECUTÁVEIS, não como erradas)",
    );
  }
  if (!existsSync(raiz(`src/data/polling/places-${STATE_UF}.json`))) {
    lacunas.push("camada submunicipal ausente em src/data/polling");
  }

  return { contexto: base, lacunas };
}

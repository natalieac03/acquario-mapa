import { apiRequest } from "../auth/api";
import type {
  ConsultaEmendas,
  ExecucaoEmendasApi,
  MunicipioEmendasApi,
  ParlamentarEmendasApi,
  RespostaEmendasApi,
} from "../types/agent";

/**
 * Adaptador de API das emendas para o agente.
 *
 * Módulo à parte, e não código dentro de `agentTools.ts`, por uma restrição
 * dura: `agentTools.ts` roda também em Node (a suíte de `scripts/tests/`), e
 * `../auth/api` lê `import.meta.env` no topo do arquivo — importá-lo de lá
 * derrubaria o motor inteiro na carga, não só a ferramenta de emendas. Aqui
 * o import é isolado, e quem o alcança é o carregador injetado pelo painel
 * (ou o `import()` preguiçoso, dentro de try/catch).
 *
 * Nada é somado aqui. Quem soma é o warehouse: cada recorte é uma requisição
 * a uma mart materializada, pela MESMA rota que a aba Emendas usa. Duas somas
 * independentes divergem no dia em que uma das duas muda.
 */

/** Teto das rotas. Pedimos o recorte inteiro e truncamos declarando. */
const LIMITE_MUNICIPIOS = 500;
const LIMITE_PARLAMENTARES = 200;

type Pagina<T> = { items: T[]; total: number };

function janela(anoMinimo: number, anoMaximo?: number) {
  const partes = [`ano_min=${anoMinimo}`];
  if (anoMaximo !== undefined) partes.push(`ano_max=${anoMaximo}`);
  return partes.join("&");
}

export async function carregarEmendasDaApi(
  consulta: ConsultaEmendas,
): Promise<RespostaEmendasApi> {
  const periodo = janela(consulta.anoMinimo, consulta.anoMaximo);

  if (consulta.recorte === "execucao") {
    const execucao = await apiRequest<ExecucaoEmendasApi>(
      `/transferegov/emendas/parlamentares/execucao?parlamentar=${encodeURIComponent(
        consulta.parlamentar,
      )}&${periodo}`,
    );
    return { recorte: "execucao", execucao };
  }

  if (consulta.recorte === "municipios") {
    const pagina = await apiRequest<Pagina<MunicipioEmendasApi>>(
      `/transferegov/emendas/municipios?${periodo}&limit=${LIMITE_MUNICIPIOS}` +
        `&sort_by=valor&order=desc&parlamentar=${encodeURIComponent(
          consulta.parlamentar,
        )}`,
    );
    return {
      recorte: "municipios",
      municipios: pagina.items,
      total: pagina.total,
    };
  }

  const pagina = await apiRequest<Pagina<ParlamentarEmendasApi>>(
    `/transferegov/emendas/parlamentares?${periodo}&limit=${LIMITE_PARLAMENTARES}`,
  );
  return {
    recorte: "parlamentares",
    parlamentares: pagina.items,
    total: pagina.total,
  };
}

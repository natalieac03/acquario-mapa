/**
 * Insumos da aba Oportunidades: quais pleitos dá para comparar e quais dos sete tipos têm
 * dado para existir. Puro (sem React nem fetch). Tipo sem insumo sai INDISPONÍVEL com o
 * motivo, nunca "0 municípios": zero diz "procurei e não achei"; o certo é "não tenho
 * como procurar" (ausência nunca vira zero, aplicado ao tipo inteiro).
 * - Insumo verificado no snapshot carregado, não numa lista fixa: rodado o ETL do bloco
 *   partidário, os tipos dele voltam sozinhos. Mobilização exige similaridade e comparecimento.
 * - Pleito só é base territorial com COBERTURA_MINIMA_DO_PLEITO (meio estado, corte grosso
 *   que separa disputa estadual de municipal); os descartados saem listados.
 * - Referência = mais recente com cobertura; comparação = mais recente dos restantes,
 *   preferindo o MESMO cargo. Entre cargos é permitido (lift é razão contra o próprio
 *   pleito) mas sai em avisoDeComparacao, nos avisos de cada território e no cabeçalho.
 * - Limiar que deixa passar > 95% ou < 2% é marcado poucoSeletivo e exibido com a contagem;
 *   nunca reajustado aqui (limiar movido após ver o resultado é o que o gate impede).
 */
import type { CandidateContest, CandidateDataset } from "../types/candidate/index.ts";
import type { ContestMetrics, TerritoryMetrics } from "../types/opportunity";
import type { OpportunityTypeId } from "./opportunityTypes";

export const COBERTURA_MINIMA_DO_PLEITO = 0.5;

export type PleitoDescartado = {
  contestId: string;
  electionYear: number;
  officeName: string;
  municipiosComVoto: number;
};

export type SelecaoDePleitos = {
  atual: CandidateContest;
  anterior: CandidateContest | null;
  entreCargos: boolean;
  avisoDeComparacao: string | null;
  descartados: PleitoDescartado[];
  minimoDeMunicipios: number;
};

export function selecionarPleitos(
  dataset: CandidateDataset,
  totalDeMunicipios: number,
): SelecaoDePleitos | null {
  const minimoDeMunicipios = Math.ceil(
    totalDeMunicipios * COBERTURA_MINIMA_DO_PLEITO,
  );

  const elegiveis: CandidateContest[] = [];
  const descartados: PleitoDescartado[] = [];

  for (const contest of dataset.contests ?? []) {
    if (contest.municipiosComVoto >= minimoDeMunicipios) {
      elegiveis.push(contest);
    } else {
      descartados.push({
        contestId: contest.id,
        electionYear: contest.electionYear,
        officeName: contest.officeName,
        municipiosComVoto: contest.municipiosComVoto,
      });
    }
  }

  if (elegiveis.length === 0) return null;

  const ordenados = [...elegiveis].sort(
    (a, b) => b.electionYear - a.electionYear || b.round - a.round,
  );

  const atual = ordenados[0];
  const restantes = ordenados.slice(1);
  const mesmoCargo = restantes.find(
    (contest) => contest.officeCode === atual.officeCode,
  );
  const anterior = mesmoCargo ?? restantes[0] ?? null;
  const entreCargos =
    anterior !== null && anterior.officeCode !== atual.officeCode;

  return {
    atual,
    anterior,
    entreCargos,
    avisoDeComparacao: entreCargos
      ? `Comparação entre cargos diferentes: ${atual.officeName} ` +
        `${atual.electionYear} contra ${anterior?.officeName} ` +
        `${anterior?.electionYear}. O snapshot não traz dois pleitos do mesmo ` +
        "cargo com cobertura estadual. O lift é uma posição relativa dentro de " +
        "cada pleito, o que torna a comparação possível, mas ela mistura " +
        "disputas de natureza diferente — leia a tendência com essa ressalva."
      : null,
    descartados,
    minimoDeMunicipios,
  };
}

export type StatusDoInsumo = {
  disponivel: boolean;
  motivo: string;
};

export type InsumosPorTipo = Record<OpportunityTypeId, StatusDoInsumo>;

const DISPONIVEL: StatusDoInsumo = { disponivel: true, motivo: "" };

function semAnterior(selecao: SelecaoDePleitos): StatusDoInsumo {
  return {
    disponivel: false,
    motivo:
      "Depende de duas eleições comparáveis; o snapshot da candidatura traz " +
      `apenas um pleito com cobertura de pelo menos ${selecao.minimoDeMunicipios} ` +
      "municípios. Sem o pleito anterior não há tendência para observar.",
  };
}

function semBloco(metricas: ContestMetrics): StatusDoInsumo {
  return {
    disponivel: false,
    motivo:
      "Depende da votação do partido por município no mesmo pleito. O campo " +
      "existe no formato do snapshot (`percentualDoPartido`), mas está nulo em " +
      `${metricas.territorios.length} de ${metricas.territorios.length} ` +
      "territórios: o ETL atual só processa votação por partido em pleito " +
      "municipal. Preencher exige processar a votação partidária do cargo " +
      "proporcional correspondente.",
  };
}

function semSimilaridade(ancoras: TerritoryMetrics[]): StatusDoInsumo {
  return {
    disponivel: false,
    motivo:
      ancoras.length === 0
        ? "Depende de territórios âncora — os de desempenho comprovadamente " +
          "acima da média — e nenhum território do pleito atual atinge o lift " +
          "mínimo com o volume mínimo de válidos. Sem âncora não há perfil de " +
          "referência com que comparar."
        : "Depende de similaridade de perfil, e nenhum território reuniu " +
          "variáveis socioeconômicas suficientes para o cálculo de Gower.",
  };
}

const SEM_COMPARECIMENTO: StatusDoInsumo = {
  disponivel: false,
  motivo:
    "Depende do comparecimento por município, que não existe em nenhum " +
    "snapshot deste projeto. Exige um ETL novo sobre o detalhe de votação " +
    "por município e zona do TSE. Enquanto isso, o tipo não é vazio: é " +
    "incalculável.",
};

export function avaliarInsumos(argumentos: {
  selecao: SelecaoDePleitos;
  metricas: ContestMetrics;
  ancoras: TerritoryMetrics[];
  territoriosComSimilaridade: number;
  territoriosComComparecimento: number;
}): InsumosPorTipo {
  const {
    selecao,
    metricas,
    ancoras,
    territoriosComSimilaridade,
    territoriosComComparecimento,
  } = argumentos;
  const comBloco = metricas.territorios.filter(
    (territorio) => territorio.participacaoNoBloco !== null,
  ).length;
  const anterior = selecao.anterior !== null ? DISPONIVEL : semAnterior(selecao);
  const bloco = comBloco > 0 ? DISPONIVEL : semBloco(metricas);
  const temSimilaridade = territoriosComSimilaridade > 0 && ancoras.length > 0;
  const similaridade = temSimilaridade ? DISPONIVEL : semSimilaridade(ancoras);
  const mobilizacao =
    temSimilaridade && territoriosComComparecimento > 0
      ? DISPONIVEL
      : territoriosComComparecimento === 0
        ? SEM_COMPARECIMENTO
        : similaridade;

  return {
    consolidacao: anterior,
    recuperacao: anterior,
    forcaPessoal: bloco,
    afinidadeNaoConvertida: bloco,
    expansao: similaridade,
    novaFronteira: similaridade,
    mobilizacao,
  };
}

export function contarTiposDisponiveis(insumos: InsumosPorTipo): number {
  return Object.values(insumos).filter((status) => status.disponivel).length;
}

export type DiagnosticoDeLimiar = {
  rotulo: string;
  corte: string;
  passam: number;
  total: number;
  poucoSeletivo: boolean;
};

function diagnosticar(
  rotulo: string,
  corte: string,
  passam: number,
  total: number,
): DiagnosticoDeLimiar {
  const fracao = total > 0 ? passam / total : 0;
  return {
    rotulo,
    corte,
    passam,
    total,
    poucoSeletivo: total > 0 && (fracao > 0.95 || fracao < 0.02),
  };
}

export function diagnosticarLimiares(
  metricas: ContestMetrics,
  similaridades: ReadonlyMap<string, number | null>,
  limiares: {
    liftAlto: number;
    liftBaixo: number;
    similaridadeAlta: number;
    minimoDeValidos: number;
  },
): DiagnosticoDeLimiar[] {
  const territorios = metricas.territorios;
  const total = territorios.length;

  const comSimilaridade = [...similaridades.values()].filter(
    (valor): valor is number => valor !== null,
  );

  return [
    diagnosticar(
      "Desempenho alto",
      `lift ≥ ${limiares.liftAlto}`,
      territorios.filter((t) => t.lift !== null && t.lift >= limiares.liftAlto)
        .length,
      total,
    ),
    diagnosticar(
      "Desempenho baixo",
      `lift < ${limiares.liftBaixo}`,
      territorios.filter((t) => t.lift !== null && t.lift < limiares.liftBaixo)
        .length,
      total,
    ),
    diagnosticar(
      "Perfil compatível",
      `similaridade ≥ ${limiares.similaridadeAlta}%`,
      comSimilaridade.filter((valor) => valor >= limiares.similaridadeAlta)
        .length,
      comSimilaridade.length,
    ),
    diagnosticar(
      "Volume suficiente",
      `≥ ${limiares.minimoDeValidos} válidos`,
      territorios.filter((t) => t.validos >= limiares.minimoDeValidos).length,
      total,
    ),
  ];
}

/**
 * Seções de concentração: a curva acumulada dos votos com os marcos (5, 10 e 20 maiores e
 * o ponto em que se chega à metade dos votos) e os rankings, em duas seções para cada
 * ranking caber inteiro numa página. A curva tem 48 mm: basta para a leitura e deixa o
 * ranking de votos caber na mesma página.
 */
import { formatInteger, formatPercent } from "../electorate.ts";
import type { ReportAnalysis } from "../reportAnalysis/index.ts";
import type { ReportDataset } from "../reportDataset.ts";
import type { ReportChart, ReportSection, ReportSource, ReportTable } from "../reportModel/index.ts";
import { MAX_LINHAS_RANKING, contarMunicipios, pct, tabelaRanking } from "./apoio.ts";

type Concentracao = ReportAnalysis["concentracao"];
type Entrada = {
  reportDataset: ReportDataset;
  analysis: ReportAnalysis;
  fonteEleitoral: ReportSource;
};

export function marcosDaCurva(concentracao: Concentracao) {
  const marcos = [5, 10, 20]
    .filter((corte) => corte <= concentracao.municipios)
    .map((corte) => {
      const ponto = concentracao.pontos[corte - 1];
      return {
        posicao: corte,
        acumuladoPct: ponto.acumuladoPct,
        label: `${corte} municípios: ${formatPercent(ponto.acumuladoPct)}`,
      };
    });
  if (concentracao.municipiosParaMetade !== null) {
    const ponto = concentracao.pontos[concentracao.municipiosParaMetade - 1];
    marcos.push({
      posicao: concentracao.municipiosParaMetade,
      acumuladoPct: ponto.acumuladoPct,
      label: `${formatInteger(concentracao.municipiosParaMetade)} reúnem metade dos votos`,
    });
  }
  return marcos;
}

export function pontosDoPareto(concentracao: Concentracao) {
  return concentracao.pontos.map((ponto) => ({
    posicao: ponto.posicao,
    label: ponto.nome,
    participacaoPct: ponto.participacaoPct,
    acumuladoPct: ponto.acumuladoPct,
  }));
}

export function cartoesDosCortes(concentracao: Concentracao) {
  const corte = (label: string, valor: number | null) => ({ label, value: pct(valor), note: "dos votos do pleito" });
  return [
    corte("Nos 5 maiores", concentracao.top5Pct),
    corte("Nos 10 maiores", concentracao.top10Pct),
    corte("Nos 20 maiores", concentracao.top20Pct),
  ];
}

function graficoDePareto({ reportDataset, analysis, fonteEleitoral }: Entrada): ReportChart {
  const { concentracao } = analysis;
  const total = concentracao.municipios;
  return {
    id: "concentracao-pareto",
    title: "Curva acumulada dos votos (Pareto)",
    subtitle: `${reportDataset.electionYear} · ${contarMunicipios(total)} com voto apurado · ambas as séries em % do mesmo total de votos`,
    legend: [
      { label: "% dos votos do município", kind: "barra", step: 0 },
      { label: "% acumulado", kind: "linha", step: 1 },
      { label: "marcos anotados", kind: "ponto", step: 2 },
    ],
    description:
      `Os municípios entram do mais votado ao menos votado; a linha soma a participação de cada um até chegar a 100%. ` +
      `Os ${Math.min(5, total)} primeiros reúnem ${pct(concentracao.top5Pct)} dos votos, os 10 primeiros ${pct(concentracao.top10Pct)} e os 20 primeiros ${pct(concentracao.top20Pct)}. ` +
      (concentracao.municipiosParaMetade === null
        ? "Sem votos apurados no recorte, não há curva acumulada."
        : `${contarMunicipios(concentracao.municipiosParaMetade)} reúnem metade dos votos do pleito.`),
    source: fonteEleitoral,
    plotHeight: 48,
    spec: {
      kind: "pareto",
      points: pontosDoPareto(concentracao),
      marcos: marcosDaCurva(concentracao),
      axis: { label: "Participação nos votos", unit: "% dos votos", decimals: 0 },
    },
  };
}

function tabelaDasMaioresVotacoes({ analysis, fonteEleitoral }: Entrada): ReportTable {
  const { concentracao } = analysis;
  return tabelaRanking({
    id: "ranking-votos",
    title: "Maiores votações em números absolutos",
    subtitle: "Volume: onde saiu mais voto, independentemente do tamanho da cidade.",
    columns: [
      { header: "Posição", format: "numero" },
      { header: "Município", format: "texto" },
      { header: "Votos", format: "inteiro" },
      { header: "% dos votos da candidatura", format: "percentual", decimals: 2 },
      { header: "% acumulado", format: "percentual", decimals: 2 },
    ],
    rows: concentracao.pontos.slice(0, MAX_LINHAS_RANKING).map((ponto) => [
      ponto.posicao,
      ponto.nome,
      ponto.votos,
      ponto.participacaoPct,
      ponto.acumuladoPct,
    ]),
    notes: [
      "Muito voto absoluto costuma acompanhar cidade grande; a leitura de desempenho é a tabela seguinte.",
    ],
    source: fonteEleitoral,
    totalDisponivel: concentracao.municipios,
  });
}

function secaoConcentracao(entrada: Entrada): ReportSection {
  const { concentracao } = entrada.analysis;
  return {
    id: "concentracao",
    title: "Concentração dos votos",
    subtitle:
      "Quanto do resultado veio de poucas cidades — a curva acumulada e os cortes.",
    startsNewPage: true,
    blocks: [
      { kind: "grafico", chart: graficoDePareto(entrada) },
      {
        kind: "cartoes",
        colunas: 3,
        items: cartoesDosCortes(concentracao),
      },
      { kind: "paragrafo", text: concentracao.criterio, tone: "suave" },
      { kind: "tabela", table: tabelaDasMaioresVotacoes(entrada) },
    ],
  };
}

function tabelaDosMaioresPercentuais({ reportDataset, fonteEleitoral }: Entrada): ReportTable {
  const porPercentual = [...reportDataset.analiticos]
    .sort(
      (a, b) =>
        (b.percentualValidos as number) - (a.percentualValidos as number) ||
        b.votos - a.votos,
    )
    .slice(0, MAX_LINHAS_RANKING);
  return tabelaRanking({
    id: "ranking-percentual",
    title: "Maiores percentuais dos votos válidos",
    subtitle:
      "Desempenho relativo: entre os municípios com denominador apurado.",
    columns: [
      { header: "Município", format: "texto" },
      { header: "% dos válidos", format: "percentual", decimals: 2 },
      { header: "Votos", format: "inteiro" },
      { header: "Votos válidos do município", format: "inteiro" },
    ],
    rows: porPercentual.map((municipio) => [
      municipio.nome,
      municipio.percentualValidos,
      municipio.votos,
      municipio.validos,
    ]),
    notes: [
      `${contarMunicipios(reportDataset.municipios.length - reportDataset.analiticos.length)} ficaram fora desta tabela por não ter total de válidos apurado — nenhum deles entra valendo zero.`,
    ],
    source: fonteEleitoral,
    totalDisponivel: reportDataset.analiticos.length,
  });
}

function tabelaDasMelhoresColocacoes({ reportDataset, fonteEleitoral }: Entrada): ReportTable {
  const comPosicao = reportDataset.municipios.filter(
    (municipio) => municipio.posicaoNoMunicipio !== null,
  );
  const melhoresPosicoes = [...comPosicao]
    .sort(
      (a, b) =>
        (a.posicaoNoMunicipio as number) - (b.posicaoNoMunicipio as number) ||
        b.votos - a.votos,
    )
    .slice(0, MAX_LINHAS_RANKING);
  return tabelaRanking({
    id: "ranking-posicao",
    title: "Melhores colocações municipais",
    subtitle:
      "Competitividade: em que cidades a candidatura terminou mais à frente.",
    columns: [
      { header: "Município", format: "texto" },
      { header: "Posição no município", format: "numero" },
      { header: "Candidaturas com voto", format: "inteiro" },
      { header: "Votos", format: "inteiro" },
      { header: "% dos válidos", format: "percentual", decimals: 2 },
    ],
    rows: melhoresPosicoes.map((municipio) => [
      municipio.nome,
      municipio.posicaoNoMunicipio,
      municipio.candidaturasComVoto,
      municipio.votos,
      municipio.percentualValidos,
    ]),
    notes: [
      "A colocação é entre as candidaturas com voto apurado no município, como o TSE publica.",
    ],
    source: fonteEleitoral,
    totalDisponivel: comPosicao.length,
  });
}

export function secoesConcentracao(input: Entrada): ReportSection[] {
  const rankings: ReportSection = {
    id: "rankings",
    title: "Rankings de desempenho e competitividade",
    subtitle:
      "As duas leituras que não dependem do tamanho da cidade, cada uma com o seu critério declarado.",
    startsNewPage: true,
    blocks: [
      { kind: "tabela", table: tabelaDosMaioresPercentuais(input) },
      { kind: "tabela", table: tabelaDasMelhoresColocacoes(input) },
    ],
  };
  return [secaoConcentracao(input), rankings];
}

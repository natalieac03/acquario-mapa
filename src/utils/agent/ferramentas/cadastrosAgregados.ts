/**
 * Ferramenta `cadastros_agregados`: contagens de cadastros da campanha por
 * município ou bairro, só agregadas e sob k-anonimato.
 *
 * - Limiar k = o da base, com piso inegociável K_ANONIMATO_MINIMO (5): nenhum grupo
 *   com menos de 5 cadastros sai daqui. Só grupos visíveis (k ou mais) viram linha;
 *   município oculto pelo servidor (suppressed) conta como suprimido.
 * - Motor da camada de cadastros: mesma janela, fontes e status padrão do mapa
 *   (consentimento revogado fica fora); o recorte é o estado padrão da camada,
 *   opcionalmente filtrado por município.
 * - Modo "api" (sem registros no navegador): as linhas vêm do resumo do servidor,
 *   que já aplicou o mesmo limiar (piso igual ou maior). Por bairro, soma os
 *   clusters (bairro + prefixo de CEP) revelados; os abaixo do limiar nem chegam,
 *   e o servidor só informa quantos foram, no estado inteiro.
 */
import type {
  ArgumentosFerramenta,
  ContextoAgente,
  FonteFerramenta,
  OrdemFerramenta,
  RespostaFerramenta,
} from "../../../types/agent";
import type { MunicipalityProfile } from "../../../types/electorate";
import type {
  RegistrationApiSummary,
  RegistrationModel,
  RegistrationState,
} from "../../../types/registrations";
import {
  buildRegistrationModel,
  buildRegistrationModelFromSummary,
  getDefaultRegistrationState,
  normalizeNeighborhoodKey,
} from "../../registrations/index.ts";
import { plural, truncar } from "../avisos.ts";
import { arredondar } from "../comum.ts";
import { K_ANONIMATO_MINIMO } from "../contrato.ts";
import {
  resolverLimite,
  resolverMunicipioDoArgumento,
  resolverOrdem,
  textoPreenchido,
} from "../resolvers.ts";

type Metadados = NonNullable<ContextoAgente["cadastrosMetadados"]>;
type Grupo = { municipio: string; codigoIbge: string; bairro: string; contagem: number };
type Agrupado = {
  linhas: Array<Record<string, unknown>>;
  gruposSuprimidos: number;
  cadastrosExibidos: number;
};
type Recorte = {
  k: number;
  ordem: OrdemFerramenta;
  municipio: MunicipalityProfile | null;
  estado: RegistrationState;
  avisos: string[];
};

function limiarPrivacidade(contexto: ContextoAgente) {
  return Math.max(
    K_ANONIMATO_MINIMO,
    contexto.cadastrosMetadados?.limiarPrivacidade ?? K_ANONIMATO_MINIMO,
  );
}

function fonteDosCadastros(metadados: Metadados): FonteFerramenta {
  return {
    descricao:
      metadados.modo === "synthetic-demo"
        ? "Cadastros de apoiadores — base sintética de demonstração (não representa pessoas reais)"
        : "Cadastros de apoiadores da campanha",
    ano: Number(metadados.dataReferencia.slice(0, 4)) || undefined,
  };
}

function avisosDePrivacidade(metadados: Metadados, k: number, avisos: string[]) {
  if (metadados.modo === "synthetic-demo") {
    avisos.push(
      metadados.aviso ??
        "Dados totalmente sintéticos para demonstração; não representam pessoas reais.",
    );
  }
  avisos.push(
    `k-anonimato aplicado: grupos com menos de ${k} cadastros são suprimidos por privacidade e não aparecem nas linhas. A ferramenta nunca devolve registro individual nem dado pessoal.`,
  );
}

function bairrosVisiveis(grupos: Grupo[], recorte: Recorte): Agrupado {
  const visiveis = grupos
    .filter((grupo) => grupo.contagem >= recorte.k)
    .sort(
      (a, b) =>
        (recorte.ordem === "menores" ? a.contagem - b.contagem : b.contagem - a.contagem) ||
        a.bairro.localeCompare(b.bairro, "pt-BR"),
    );
  return {
    gruposSuprimidos: 0,
    cadastrosExibidos: visiveis.reduce((soma, grupo) => soma + grupo.contagem, 0),
    linhas: visiveis.map((grupo) => ({
      codigoIbge: grupo.codigoIbge,
      municipio: grupo.municipio,
      bairro: grupo.bairro,
      cadastros: grupo.contagem,
    })),
  };
}

function somarNoGrupo(grupos: Map<string, Grupo>, chave: string, novo: Omit<Grupo, "contagem">, quantos: number) {
  const grupo = grupos.get(chave) ?? { ...novo, contagem: 0 };
  grupo.contagem += quantos;
  grupos.set(chave, grupo);
}

function porMunicipio(modelo: RegistrationModel, recorte: Recorte): Agrupado {
  const { k, ordem } = recorte;
  const comCadastro = modelo.allItems.filter((item) => item.total > 0 || item.suppressed);
  const visiveis = comCadastro
    .filter((item) => !item.suppressed && item.total >= k)
    .sort(
      (a, b) =>
        (ordem === "menores" ? a.total - b.total : b.total - a.total) ||
        a.municipality.name.localeCompare(b.municipality.name, "pt-BR"),
    );
  return {
    gruposSuprimidos: comCadastro.filter((item) => item.suppressed || item.total < k).length,
    cadastrosExibidos: visiveis.reduce((soma, item) => soma + item.total, 0),
    linhas: visiveis.map((item) => ({
      codigoIbge: item.municipality.ibgeCode,
      municipio: item.municipality.name,
      cadastros: item.total,
      cadastrosUltimos30Dias: item.recent,
      acompanhamentosPendentes: item.pending,
      porDezMilEleitores: arredondar(item.rate),
      eleitorado: item.municipality.electorate,
      posicaoEstado: item.rank,
    })),
  };
}

function porBairroDoResumo(
  modelo: RegistrationModel,
  resumo: RegistrationApiSummary,
  recorte: Recorte,
): Agrupado {
  const grupos = new Map<string, Grupo>();
  for (const cluster of modelo.availableClusters) {
    if (recorte.municipio && cluster.municipalityId !== recorte.municipio.ibgeCode) continue;
    somarNoGrupo(
      grupos,
      `${cluster.municipalityId}|${cluster.neighborhoodKey}`,
      { municipio: cluster.municipalityName, codigoIbge: cluster.municipalityId, bairro: cluster.neighborhood },
      cluster.count,
    );
  }
  const gruposSuprimidos = resumo.suppressed_cluster_count;
  if (recorte.municipio && gruposSuprimidos > 0) {
    recorte.avisos.push(
      "A contagem de grupos suprimidos é do estado inteiro: o servidor não informa onde eles estão.",
    );
  }
  return { ...bairrosVisiveis([...grupos.values()], recorte), gruposSuprimidos };
}

function porBairroDosRegistros(contexto: ContextoAgente, recorte: Recorte): Agrupado {
  const statusValidos = new Set(recorte.estado.statuses);
  const grupos = new Map<string, Grupo>();
  for (const registro of contexto.cadastros) {
    if (!statusValidos.has(registro.followUpStatus)) continue;
    if (recorte.municipio && registro.municipalityId !== recorte.municipio.ibgeCode) continue;
    somarNoGrupo(
      grupos,
      `${registro.municipalityId}|${normalizeNeighborhoodKey(registro.neighborhood)}`,
      { municipio: registro.municipalityName, codigoIbge: registro.municipalityId, bairro: registro.neighborhood },
      1,
    );
  }
  const todos = [...grupos.values()];
  return {
    ...bairrosVisiveis(todos, recorte),
    gruposSuprimidos: todos.filter((grupo) => grupo.contagem < recorte.k).length,
  };
}

function semBase(agrupamento: string, k: number): RespostaFerramenta {
  return {
    ok: true,
    tipo: "cadastros_agregados",
    total: 0,
    dados: [],
    fonte: { descricao: "Cadastros de apoiadores da campanha" },
    avisos: ["Nenhuma base de cadastros de apoiadores está carregada nesta sessão."],
    resumo: { agrupamento, limiarPrivacidade: k },
  };
}

function avisarSuprimidos(agrupado: Agrupado, agrupamento: string, k: number, avisos: string[]) {
  const n = agrupado.gruposSuprimidos;
  if (n === 0) return;
  const unidade = agrupamento === "bairro" ? plural(n, "bairro", "bairros") : plural(n, "município", "municípios");
  avisos.push(
    `${n} ${unidade} ${plural(n, "tinha", "tinham")} menos de ${k} cadastros e ${plural(n, "foi suprimido", "foram suprimidos")} por privacidade.`,
  );
}

function montarRecorte(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
  k: number,
  avisos: string[],
): Recorte | { falha: RespostaFerramenta } {
  const termo = textoPreenchido(argumentos.municipio);
  const resolvido = termo ? resolverMunicipioDoArgumento(contexto, termo, avisos) : null;
  if (resolvido && "falha" in resolvido) return resolvido;
  const municipio = resolvido?.municipio ?? null;
  const estado = { ...getDefaultRegistrationState(), municipalityId: municipio?.ibgeCode ?? null };
  return { k, ordem: resolverOrdem(argumentos.ordem), municipio, estado, avisos };
}

function agrupar(
  agrupamento: "municipio" | "bairro",
  fontes: {
    contexto: ContextoAgente;
    modelo: RegistrationModel;
    resumo: RegistrationApiSummary | null;
    recorte: Recorte;
  },
): Agrupado {
  const { contexto, modelo, resumo, recorte } = fontes;
  if (agrupamento === "municipio") return porMunicipio(modelo, recorte);
  return resumo ? porBairroDoResumo(modelo, resumo, recorte) : porBairroDosRegistros(contexto, recorte);
}

export async function executarCadastrosAgregados(
  argumentos: ArgumentosFerramenta,
  contexto: ContextoAgente,
): Promise<RespostaFerramenta> {
  const avisos: string[] = [];
  const agrupamento = argumentos.agrupamento === "bairro" ? "bairro" : "municipio";
  const k = limiarPrivacidade(contexto);
  const metadados = contexto.cadastrosMetadados;
  const resumo = contexto.cadastros.length === 0 ? contexto.cadastrosResumo : null;
  if ((contexto.cadastros.length === 0 && !resumo) || !metadados) return semBase(agrupamento, k);

  const recorte = montarRecorte(argumentos, contexto, k, avisos);
  if ("falha" in recorte) return recorte.falha;
  const { municipio, estado } = recorte;

  const modelo = resumo
    ? buildRegistrationModelFromSummary(resumo, contexto.municipios, estado)
    : buildRegistrationModel(contexto.cadastros, contexto.municipios, estado, metadados.dataReferencia, k);
  const fonte = fonteDosCadastros(metadados);
  avisosDePrivacidade(metadados, k, avisos);

  const agrupado = agrupar(agrupamento, { contexto, modelo, resumo, recorte });
  avisarSuprimidos(agrupado, agrupamento, k, avisos);

  const plurais = agrupamento === "bairro" ? "bairros" : "municípios";
  return {
    ok: true,
    tipo: "cadastros_agregados",
    total: agrupado.linhas.length,
    dados: truncar(agrupado.linhas, resolverLimite(argumentos.limite), avisos, plurais),
    fonte,
    avisos,
    resumo: {
      agrupamento,
      municipio: municipio?.name ?? null,
      dataReferencia: metadados.dataReferencia,
      limiarPrivacidade: k,
      gruposSuprimidos: agrupado.gruposSuprimidos,
      cadastrosExibidos: agrupado.cadastrosExibidos,
      municipiosCobertos: modelo.coveredMunicipalityCount,
      modo: metadados.modo,
      ordem: recorte.ordem,
    },
  };
}

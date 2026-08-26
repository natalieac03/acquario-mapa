import { Compass } from "lucide-react";
import {
  COR_SEM_CLASSIFICACAO,
  CORES_OPORTUNIDADES,
} from "../config/coresOportunidades";
import type { OpportunitiesLayerController } from "../hooks/useOpportunitiesLayer";
import { pedirAbrirJanela } from "../utils/uiBus";
import { TIPOS, type OpportunityTypeId } from "../utils/opportunityTypes";

/**
 * Aba "Oportunidades" do painel — a irmã de mapa da janela do ☰.
 *
 * A DIVISÃO DE TRABALHO entre as duas é deliberada e vale conhecer:
 * - esta ABA responde "ONDE": pinta o território pelos sete tipos, filtra por
 *   tipo e lista os municípios de cada um. É leitura de mapa.
 * - a JANELA (☰ → Oportunidades) responde "POR QUÊ": limiares, âncoras, gate
 *   estatístico, validação contra modelo nulo, diagnóstico de insumos. É
 *   leitura de método.
 * Duplicar o método aqui deixaria a aba com três telas de texto na frente do
 * mapa; esconder o método tornaria a classificação um oráculo. O link no
 * rodapé faz a ponte.
 *
 * Clique simples num chip alterna o tipo; clique duplo isola. Ambos vêm do
 * hook, para o mapa e a aba nunca divergirem sobre o que está ativo.
 */

const TIPOS_ORDENADOS = Object.keys(TIPOS) as OpportunityTypeId[];

export function OpportunitiesTab({
  controller,
  onSelectMunicipality,
}: {
  controller: OpportunitiesLayerController;
  onSelectMunicipality: (id: string) => void;
}) {
  const { state, model, toggleTipo, isolarTipo } = controller;

  if (!model.disponivel) {
    return (
      <div className="oportunidades-aba">
        <p className="oportunidades-aba__aviso">
          A classificação de oportunidades precisa da trajetória da candidatura
          e dos indicadores socioeconômicos — e ao menos um deles ainda está
          pendente nesta instalação. Rode os ETLs indicados no
          <code> LEIA-PRIMEIRO.md</code> e recarregue.
        </p>
      </div>
    );
  }

  const semClassificacao = model.total - model.classificados;

  return (
    <div className="oportunidades-aba">
      <p className="oportunidades-aba__resumo">
        {model.classificados} de {model.total} municípios classificados nos
        sete tipos de território.
        {semClassificacao > 0 &&
          ` Os ${semClassificacao} restantes ficam cinza — abaixo do mínimo de
          votos válidos ou sem razão que os enquadre; cinza é "não
          classificado", nunca "sem valor".`}
      </p>

      <div className="oportunidades-aba__chips" role="group" aria-label="Tipos de território">
        {TIPOS_ORDENADOS.map((tipo) => {
          const ativo = state.tiposAtivos.has(tipo);
          const contagem = model.contagens.get(tipo) ?? 0;
          return (
            <button
              key={tipo}
              type="button"
              className={ativo ? "oportunidades-chip is-active" : "oportunidades-chip"}
              onClick={() => toggleTipo(tipo)}
              onDoubleClick={() => isolarTipo(tipo)}
              title={`${TIPOS[tipo].pergunta} Clique para alternar; clique duplo isola.`}
              aria-pressed={ativo}
            >
              <span
                className="oportunidades-chip__cor"
                style={{ backgroundColor: CORES_OPORTUNIDADES[tipo] }}
                aria-hidden
              />
              <span className="oportunidades-chip__rotulo">{TIPOS[tipo].label}</span>
              <span className="oportunidades-chip__contagem">{contagem}</span>
            </button>
          );
        })}
        <span className="oportunidades-chip is-static" aria-hidden>
          <span
            className="oportunidades-chip__cor"
            style={{ backgroundColor: COR_SEM_CLASSIFICACAO }}
          />
          <span className="oportunidades-chip__rotulo">Sem classificação</span>
          <span className="oportunidades-chip__contagem">{semClassificacao}</span>
        </span>
      </div>

      {TIPOS_ORDENADOS.filter((tipo) => state.tiposAtivos.has(tipo)).map(
        (tipo) => {
          const municipios = [...model.items.values()]
            .filter((item) => item.tipoPrincipal === tipo)
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
          if (municipios.length === 0) return null;
          return (
            <section key={tipo} className="oportunidades-aba__grupo">
              <h4>
                <span
                  className="oportunidades-chip__cor"
                  style={{ backgroundColor: CORES_OPORTUNIDADES[tipo] }}
                  aria-hidden
                />
                {TIPOS[tipo].label} · {municipios.length}
              </h4>
              <p className="oportunidades-aba__pergunta">{TIPOS[tipo].pergunta}</p>
              <ol className="oportunidades-aba__lista">
                {municipios.map((item) => (
                  <li key={item.ibgeCode}>
                    <button
                      type="button"
                      onClick={() => onSelectMunicipality(item.ibgeCode)}
                      title={item.motivo || undefined}
                    >
                      {item.nome}
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          );
        },
      )}

      <footer className="oportunidades-aba__rodape">
        <button
          type="button"
          className="oportunidades-aba__metodo"
          onClick={() => pedirAbrirJanela("oportunidades")}
        >
          <Compass size={13} aria-hidden />
          Método, limiares e validação — janela completa
        </button>
      </footer>
    </div>
  );
}

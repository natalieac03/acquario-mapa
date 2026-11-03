/** Busca e marcação dos recortes comparados na visão Geral (até MAX_RECORTES de uma vez). */
import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { GrowthModel } from "../../types/candidate/index.ts";
import { formatInteger } from "../../utils/electorate";
import { classe } from "./comum.ts";
import { MAX_RECORTES } from "./crescimentoComum.ts";

export function SeletorDeRecortes({
  model,
  selecionados,
  onToggle,
  onLimpar,
}: {
  model: GrowthModel;
  selecionados: string[];
  onToggle: (id: string) => void;
  onLimpar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const opcoesFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = termo
      ? model.options.filter((opcao) => opcao.label.toLowerCase().includes(termo))
      : model.options;
    return lista.slice(0, 60);
  }, [busca, model.options]);
  const cheio = selecionados.length >= MAX_RECORTES;

  return (
    <aside className={classe("growth-picker")} aria-label={model.breakdownLabel}>
      <div className={classe("growth-picker__head")}>
        <strong>{model.breakdownLabel}</strong>
        {selecionados.length > 0 && (
          <button type="button" onClick={onLimpar}>
            <X size={12} aria-hidden /> limpar
          </button>
        )}
      </div>

      <label className={classe("growth-search")}>
        <Search size={14} aria-hidden />
        <input
          type="search"
          value={busca}
          placeholder="Buscar…"
          onChange={(evento) => setBusca(evento.target.value)}
        />
      </label>

      <p className={classe("growth-picker__hint")}>
        {cheio
          ? `Máximo de ${MAX_RECORTES} comparações ao mesmo tempo. Tire uma para somar outra.`
          : `Escolha até ${MAX_RECORTES} para comparar com o total.`}
      </p>

      <ul className={classe("growth-options")}>
        {opcoesFiltradas.map((opcao) => {
          const marcado = selecionados.includes(opcao.id);
          return (
            <li key={opcao.id}>
              <label className={classe(marcado ? "is-selected" : undefined)}>
                <input
                  type="checkbox"
                  checked={marcado}
                  disabled={!marcado && cheio}
                  onChange={() => onToggle(opcao.id)}
                />
                <span>{opcao.label}</span>
                <small>{formatInteger(opcao.votosRecentes)}</small>
              </label>
            </li>
          );
        })}
        {opcoesFiltradas.length === 0 && (
          <li className={classe("growth-options__vazio")}>Nada com esse nome.</li>
        )}
      </ul>

      <p className={classe("growth-picker__hint")}>
        O número ao lado é a votação no pleito mais recente em que o recorte
        aparece — votos de eleições diferentes não formam um total.
      </p>
    </aside>
  );
}

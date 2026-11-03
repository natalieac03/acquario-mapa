/**
 * Filtros que apenas estreitam o recorte de Desastres: ano, mês, status e natureza.
 *
 * Trocar o status zera is_reconhecido (os dois se contradizem; a API recusa a
 * combinação). Os anos oferecidos vêm de useAnosDisponiveis.
 */
import type { DesastresFilters } from "../../types/desastres";
import { MESES } from "./comum";

type Props = {
  filters: DesastresFilters;
  anosDisponiveis: number[];
  update: (patch: Partial<DesastresFilters>) => void;
};

const numeroOuNulo = (valor: string) => (valor ? Number(valor) : null);

export function FiltrosDoRecorte({ filters, anosDisponiveis, update }: Props) {
  return (
    <section className="desastres-aba__secao">
      <h3 className="desastres-aba__secao-titulo">Filtros do recorte</h3>
      <div className="desastres-aba__controles" role="group" aria-label="Filtros do recorte">
        <label>
          Ano
          <select aria-label="Ano" value={filters.ano ?? ""} onChange={(evento) => update({ ano: numeroOuNulo(evento.target.value) })}>
            <option value="">Todos</option>
            {anosDisponiveis.map((ano) => (
              <option key={ano} value={ano}>
                {ano}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mês
          <select aria-label="Mês" value={filters.mes ?? ""} onChange={(evento) => update({ mes: numeroOuNulo(evento.target.value) })}>
            <option value="">Todos</option>
            {MESES.map((mes) => (
              <option key={mes.numero} value={mes.numero}>
                {mes.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            aria-label="Status"
            value={filters.status ?? ""}
            onChange={(evento) =>
              update({ status: (evento.target.value || null) as DesastresFilters["status"], is_reconhecido: null })
            }
          >
            <option value="">Todos</option>
            <option>Registro</option>
            <option>Reconhecido</option>
          </select>
        </label>
        <label>
          Natureza
          <select
            aria-label="Natureza"
            value={filters.is_desastre_natural === null ? "" : String(filters.is_desastre_natural)}
            onChange={(evento) =>
              update({ is_desastre_natural: evento.target.value === "" ? null : evento.target.value === "true" })
            }
          >
            <option value="">Todas</option>
            <option value="true">Naturais</option>
            <option value="false">Não naturais</option>
          </select>
        </label>
      </div>
    </section>
  );
}

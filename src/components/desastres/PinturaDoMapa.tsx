/**
 * Faixa "O que o mapa pinta" da janela de Desastres: métrica e série.
 *
 * Fica FORA da área que rola, logo abaixo do cabeçalho: são as duas escolhas que
 * repintam o mapa atrás da janela, e quem desce até o fim do ranking não deve ter
 * de subir para trocá-las. Mesma ordem da janela de Emendas.
 */
import type { DesastresMetric } from "../../types/desastres";
import { DESASTRES_METRICS, type DesastresLayerController } from "../../hooks/useDesastresLayer";

export function PinturaDoMapa({ controller }: { controller: DesastresLayerController }) {
  return (
    <div className="desastres-pintura" role="group" aria-label="O que o mapa pinta">
      <span className="desastres-pintura__rotulo">O que o mapa pinta</span>
      <label>
        Métrica
        <select
          aria-label="Métrica"
          value={controller.metric}
          onChange={(evento) => controller.setMetric(evento.target.value as DesastresMetric)}
        >
          {DESASTRES_METRICS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Série
        <select
          aria-label="Granularidade"
          value={controller.granularidade}
          onChange={(evento) => controller.setGranularidade(evento.target.value as "ano" | "mes")}
        >
          <option value="ano">Anual</option>
          <option value="mes">Mensal</option>
        </select>
      </label>
    </div>
  );
}

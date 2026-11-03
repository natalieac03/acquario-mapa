/**
 * Máquina de estados do carregamento sob demanda (locais e votos), fora do React.
 * - O efeito que baixa os dados depende só de `active`, com o status numa referência:
 *   depender do próprio status faria a troca "idle" -> "loading" rodar o cleanup e
 *   cancelar a promessa em voo, prendendo o status em "loading".
 * - Só "idle" dispara: pedido concluído (ready/missing/error) não é refeito, e é isso
 *   que mantém o cache de módulo valendo a pena. Carregado ou carregando, não há nada a
 *   iniciar nem a cancelar.
 * - Cancelar só desfaz pedido EM VOO: resultado obtido sobrevive a desligar e religar a
 *   camada, sem novo download. Falha limpa o payload (reject).
 * - Chave nova (outro pleito) volta a "idle" para o próximo runPollingLoad buscar.
 */
import type { PollingDataStatus } from "../types/pollingPlaces";

export type PollingLoadEvent =
  | { type: "start" }
  | { type: "settle"; hasData: boolean }
  | { type: "fail" }
  | { type: "cancel" };

export function reducePollingLoadStatus(
  status: PollingDataStatus,
  event: PollingLoadEvent,
): PollingDataStatus {
  switch (event.type) {
    case "start":
      return status === "idle" ? "loading" : status;
    case "settle":
      return status === "loading"
        ? event.hasData
          ? "ready"
          : "missing"
        : status;
    case "fail":
      return status === "loading" ? "error" : status;
    case "cancel":
      return status === "loading" ? "idle" : status;
  }
}

export type PollingLoadStatusRef = { current: PollingDataStatus };

export type PollingLoadHandlers<T> = {
  publish: (status: PollingDataStatus) => void;
  receive: (dataset: T | null) => boolean;
  reject: () => void;
};

export function runPollingLoad<T>(
  statusRef: PollingLoadStatusRef,
  load: () => Promise<T | null>,
  handlers: PollingLoadHandlers<T>,
): () => void {
  const apply = (event: PollingLoadEvent) => {
    const next = reducePollingLoadStatus(statusRef.current, event);
    if (next === statusRef.current) return false;
    statusRef.current = next;
    handlers.publish(next);
    return true;
  };

  if (!apply({ type: "start" })) return () => {};

  let cancelled = false;

  void load()
    .then((dataset) => {
      if (cancelled) return;
      apply({ type: "settle", hasData: handlers.receive(dataset) });
    })
    .catch(() => {
      if (cancelled) return;
      handlers.reject();
      apply({ type: "fail" });
    });

  return () => {
    cancelled = true;
    apply({ type: "cancel" });
  };
}

export function resetPollingLoadKey(
  statusRef: PollingLoadStatusRef,
  keyRef: { current: string },
  key: string,
) {
  if (keyRef.current === key) return false;
  keyRef.current = key;
  statusRef.current = "idle";
  return true;
}

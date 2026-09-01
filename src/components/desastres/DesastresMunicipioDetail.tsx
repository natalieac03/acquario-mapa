import type { DesastresEvento, DesastresResumo } from "../../types/desastres";
export function DesastresMunicipioDetail({ detail, loading }: { detail: Record<string, unknown> | null; loading: boolean }) {
  if (loading) return <section><h3>Detalhe municipal</h3><p>Carregando detalhe…</p></section>;
  if (!detail) return <section><h3>Detalhe municipal</h3><p>Clique em um município no mapa ou ranking. Município sem registro permanece Sem dados.</p></section>;
  const resumo = detail.resumo as DesastresResumo; const eventos = detail.eventos_recentes as DesastresEvento[];
  return <section><h3>Município selecionado</h3><p><strong>{resumo.quantidade_registros}</strong> registros municipais S2ID</p><h4>Eventos recentes</h4>{eventos.length === 0 ? <p>Nenhum evento no recorte.</p> : <ul className="desastres-list">{eventos.map((event) => <li key={event.protocolo_s2id}><span>{event.data_evento ?? "Data ausente"} · {event.tipologia_descricao}</span><strong>{event.status}</strong></li>)}</ul>}</section>;
}

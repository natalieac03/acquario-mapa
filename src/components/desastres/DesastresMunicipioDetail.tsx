import type { DesastresEvento, DesastresResumo } from "../../types/desastres";

/**
 * Recorte do município selecionado no mapa ou no ranking.
 *
 * A seção existe mesmo sem seleção, e é de propósito: some do lugar, e quem
 * chega na aba não descobre que clicar num município traz mais. O estado
 * vazio diz o que fazer e repete a regra da tela — município sem registro
 * permanece "Sem dados", nunca zero.
 */
export function DesastresMunicipioDetail({
  detail,
  loading,
}: {
  detail: Record<string, unknown> | null;
  loading: boolean;
}) {
  if (loading) {
    return (
      <section className="desastres-aba__secao">
        <h3 className="desastres-aba__secao-titulo">Detalhe municipal</h3>
        <p className="desastres-aba__estado">Carregando detalhe…</p>
      </section>
    );
  }

  if (!detail) {
    return (
      <section className="desastres-aba__secao">
        <h3 className="desastres-aba__secao-titulo">Detalhe municipal</h3>
        <p className="desastres-aba__estado">
          Clique em um município no mapa ou ranking. Município sem registro permanece
          Sem dados.
        </p>
      </section>
    );
  }

  const resumo = detail.resumo as DesastresResumo;
  const eventos = detail.eventos_recentes as DesastresEvento[];

  return (
    <section className="desastres-aba__secao desastres-aba__municipio">
      <h3 className="desastres-aba__secao-titulo">Município selecionado</h3>
      <p className="desastres-aba__municipio-total">
        <strong>{resumo.quantidade_registros}</strong>
        <span>registros municipais S2ID</span>
      </p>

      <h4 className="desastres-aba__subtitulo">Eventos recentes</h4>
      {eventos.length === 0 ? (
        <p className="desastres-aba__estado">Nenhum evento no recorte.</p>
      ) : (
        <ul className="desastres-list">
          {eventos.map((evento) => (
            <li key={evento.protocolo_s2id}>
              <span>
                {evento.data_evento ?? "Data ausente"} · {evento.tipologia_descricao}
              </span>
              <strong>{evento.status}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

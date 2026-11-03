/**
 * Como ler a aba. Fecha a coluna com o mesmo tratamento de título das demais
 * seções — antes era um bloco de prosa solto no fim, sem cabeçalho e sem
 * separação do que vinha acima.
 *
 * A divergência de referência da planilha fica declarada aqui de propósito: é
 * um fato da FONTE, e omiti-lo faria os valores monetários parecerem mais
 * firmes do que são.
 */
export function DesastresMethodology() {
  return (
    <aside className="desastres-aba__secao desastres-aba__metodo">
      <h3 className="desastres-aba__secao-titulo">Como ler</h3>
      <p>Cada linha representa um registro municipal no S2ID.</p>
      <p>Um mesmo evento pode gerar registros em vários municípios.</p>
      <p>Municípios sem registro aparecem como Sem dados.</p>
      <p>Valores monetários são os valores corrigidos publicados pela fonte.</p>
      <p>
        A planilha apresenta divergência de referência: o cabeçalho menciona dezembro de
        2024, enquanto as fórmulas aparentam utilizar dezembro de 2025.
      </p>
    </aside>
  );
}

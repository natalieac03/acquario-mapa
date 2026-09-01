import { useMemo, useState } from "react";
import { moeda, paraNumero } from "../../utils/emendasBusca";
import { type AnoPerfil, ROTULO_METRICA } from "../../utils/emendasPerfil";

/**
 * Evolução anual, em SVG puro: três séries de dinheiro num gráfico e a
 * contagem de propostas em outro, logo abaixo — nunca dois eixos no mesmo
 * plano. Cada série liga e desliga; a legenda está sempre presente e a
 * cor segue a série, não a ordem em que ela aparece.
 *
 * Paleta validada (validate_palette.js, modo claro, todos os cheques):
 * cadastrado #b4531f · assinado #3b6fb6 · desembolso #2e8b57.
 */

export const SERIES_DINHEIRO = [
  { chave: "valor_cadastrado", rotulo: ROTULO_METRICA.cadastrado, cor: "#b4531f" },
  { chave: "valor_assinado", rotulo: ROTULO_METRICA.assinado, cor: "#3b6fb6" },
  { chave: "desembolso_atribuido", rotulo: "Desembolso atribuído", cor: "#2e8b57" },
] as const;

type ChaveDinheiro = (typeof SERIES_DINHEIRO)[number]["chave"];

const LARGURA = 640;
const ALTURA = 220;
const MARGEM = { topo: 12, direita: 16, base: 28, esquerda: 64 };
const MOEDA_COMPACTA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});
const NUMERO = new Intl.NumberFormat("pt-BR");

function escalaX(anos: number[]) {
  const min = Math.min(...anos);
  const max = Math.max(...anos);
  const largura = LARGURA - MARGEM.esquerda - MARGEM.direita;
  return (ano: number) =>
    MARGEM.esquerda + (max === min ? largura / 2 : ((ano - min) / (max - min)) * largura);
}

function escalaY(teto: number, altura: number) {
  const util = altura - MARGEM.topo - MARGEM.base;
  return (valor: number) => MARGEM.topo + util - (teto ? (valor / teto) * util : 0);
}

function caminho(pontos: { x: number; y: number | null }[]): string {
  let d = "";
  let aberto = false;
  for (const ponto of pontos) {
    if (ponto.y === null) {
      aberto = false;
      continue;
    }
    d += `${aberto ? "L" : "M"}${ponto.x.toFixed(1)} ${ponto.y.toFixed(1)} `;
    aberto = true;
  }
  return d.trim();
}

export function GraficoEvolucao({ anos }: { anos: AnoPerfil[] }) {
  const [ativas, setAtivas] = useState<Set<string>>(
    () => new Set<string>([...SERIES_DINHEIRO.map((s) => s.chave), "propostas"]),
  );
  const [foco, setFoco] = useState<number | null>(null);

  const alternar = (chave: string) =>
    setAtivas((atual) => {
      const proxima = new Set(atual);
      if (proxima.has(chave)) proxima.delete(chave);
      else proxima.add(chave);
      return proxima;
    });

  const listaAnos = useMemo(() => anos.map((a) => a.ano_emenda), [anos]);
  const x = useMemo(() => escalaX(listaAnos), [listaAnos]);

  const tetoDinheiro = useMemo(
    () =>
      Math.max(
        1,
        ...anos.flatMap((a) =>
          SERIES_DINHEIRO.filter((s) => ativas.has(s.chave)).map(
            (s) => paraNumero(a[s.chave as ChaveDinheiro]) ?? 0,
          ),
        ),
      ),
    [anos, ativas],
  );
  const tetoPropostas = useMemo(() => Math.max(1, ...anos.map((a) => a.propostas)), [anos]);
  const yDinheiro = escalaY(tetoDinheiro, ALTURA);
  const alturaContagem = 120;
  const yContagem = escalaY(tetoPropostas, alturaContagem);

  if (anos.length === 0) {
    return <p className="emendas-guia__vazio">Sem registros por ano no recorte.</p>;
  }

  const anoEmFoco = foco === null ? null : anos.find((a) => a.ano_emenda === foco) ?? null;

  const aoMover = (evento: React.MouseEvent<SVGSVGElement>) => {
    const caixa = evento.currentTarget.getBoundingClientRect();
    const px = ((evento.clientX - caixa.left) / caixa.width) * LARGURA;
    let melhor: number | null = null;
    let distancia = Number.POSITIVE_INFINITY;
    for (const ano of listaAnos) {
      const d = Math.abs(x(ano) - px);
      if (d < distancia) {
        distancia = d;
        melhor = ano;
      }
    }
    setFoco(melhor);
  };

  const ticksY = [0, 0.5, 1].map((f) => f * tetoDinheiro);

  return (
    <div className="emendas-evolucao">
      <div className="emendas-evolucao__legenda" role="group" aria-label="Séries do gráfico">
        {SERIES_DINHEIRO.map((serie) => (
          <button
            key={serie.chave}
            type="button"
            className={ativas.has(serie.chave) ? "is-active" : ""}
            aria-pressed={ativas.has(serie.chave)}
            onClick={() => alternar(serie.chave)}
            style={{ ["--cor" as string]: serie.cor }}
          >
            <span className="emendas-evolucao__amostra" aria-hidden />
            {serie.rotulo}
          </button>
        ))}
        <button
          type="button"
          className={ativas.has("propostas") ? "is-active" : ""}
          aria-pressed={ativas.has("propostas")}
          onClick={() => alternar("propostas")}
          style={{ ["--cor" as string]: "#6b6560" }}
        >
          <span className="emendas-evolucao__amostra" aria-hidden />
          Quantidade de propostas
        </button>
      </div>

      <svg
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        className="emendas-evolucao__svg"
        role="img"
        aria-label="Valores por ano"
        onMouseMove={aoMover}
        onMouseLeave={() => setFoco(null)}
      >
        {ticksY.map((valor) => (
          <g key={valor}>
            <line
              x1={MARGEM.esquerda}
              x2={LARGURA - MARGEM.direita}
              y1={yDinheiro(valor)}
              y2={yDinheiro(valor)}
              className="emendas-evolucao__grade"
            />
            <text x={MARGEM.esquerda - 6} y={yDinheiro(valor) + 3} className="emendas-evolucao__eixo" textAnchor="end">
              {MOEDA_COMPACTA.format(valor)}
            </text>
          </g>
        ))}
        {listaAnos.map((ano) => (
          <text key={ano} x={x(ano)} y={ALTURA - 8} className="emendas-evolucao__eixo" textAnchor="middle">
            {ano}
          </text>
        ))}
        {foco !== null && (
          <line x1={x(foco)} x2={x(foco)} y1={MARGEM.topo} y2={ALTURA - MARGEM.base} className="emendas-evolucao__cursor" />
        )}
        {SERIES_DINHEIRO.filter((s) => ativas.has(s.chave)).map((serie) => {
          const pontos = anos.map((a) => {
            const valor = paraNumero(a[serie.chave as ChaveDinheiro]);
            return { x: x(a.ano_emenda), y: valor === null ? null : yDinheiro(valor) };
          });
          return (
            <g key={serie.chave} style={{ color: serie.cor }}>
              <path d={caminho(pontos)} className="emendas-evolucao__linha" />
              {pontos.map((p, i) =>
                p.y === null ? null : (
                  <circle key={i} cx={p.x} cy={p.y} r={foco === anos[i].ano_emenda ? 5 : 3.5} className="emendas-evolucao__ponto" />
                ),
              )}
            </g>
          );
        })}
      </svg>

      {ativas.has("propostas") && (
        <svg
          viewBox={`0 0 ${LARGURA} ${alturaContagem}`}
          className="emendas-evolucao__svg emendas-evolucao__svg--contagem"
          role="img"
          aria-label="Quantidade de propostas por ano"
          onMouseMove={aoMover}
          onMouseLeave={() => setFoco(null)}
        >
          <text x={MARGEM.esquerda - 6} y={yContagem(tetoPropostas) + 3} className="emendas-evolucao__eixo" textAnchor="end">
            {NUMERO.format(tetoPropostas)}
          </text>
          <text x={MARGEM.esquerda - 6} y={yContagem(0) + 3} className="emendas-evolucao__eixo" textAnchor="end">
            0
          </text>
          {anos.map((a) => {
            const largura = Math.max(6, (LARGURA - MARGEM.esquerda - MARGEM.direita) / anos.length - 4);
            const topo = yContagem(a.propostas);
            return (
              <rect
                key={a.ano_emenda}
                x={x(a.ano_emenda) - largura / 2}
                y={topo}
                width={largura}
                height={Math.max(0, yContagem(0) - topo)}
                rx={2}
                className={`emendas-evolucao__barra${foco === a.ano_emenda ? " is-foco" : ""}`}
              />
            );
          })}
          {listaAnos.map((ano) => (
            <text key={ano} x={x(ano)} y={alturaContagem - 8} className="emendas-evolucao__eixo" textAnchor="middle">
              {ano}
            </text>
          ))}
        </svg>
      )}

      <div className="emendas-evolucao__leitura" aria-live="polite">
        {anoEmFoco ? (
          <>
            <strong>{anoEmFoco.ano_emenda}</strong>
            {SERIES_DINHEIRO.filter((s) => ativas.has(s.chave)).map((serie) => (
              <span key={serie.chave}>
                <i style={{ background: serie.cor }} aria-hidden /> {serie.rotulo}:{" "}
                {moeda(anoEmFoco[serie.chave as ChaveDinheiro])}
              </span>
            ))}
            {ativas.has("propostas") && <span>Propostas: {NUMERO.format(anoEmFoco.propostas)}</span>}
            <span>Execução no ano: {anoEmFoco.percentual_execucao === null ? "—" : `${(100 * anoEmFoco.percentual_execucao).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</span>
          </>
        ) : (
          <span>Passe o mouse sobre um ano para ler os valores. Desembolso em branco é ausência de registro, não zero.</span>
        )}
      </div>

      <table className="emendas-perfil__tabela emendas-evolucao__tabela">
        <caption className="sr-only">Valores por ano</caption>
        <thead>
          <tr>
            <th scope="col">Ano</th>
            {SERIES_DINHEIRO.map((s) => (
              <th key={s.chave} scope="col" className="is-num">{s.rotulo}</th>
            ))}
            <th scope="col" className="is-num">Propostas</th>
            <th scope="col" className="is-num">Execução</th>
          </tr>
        </thead>
        <tbody>
          {anos.map((a) => (
            <tr key={a.ano_emenda}>
              <td>{a.ano_emenda}</td>
              {SERIES_DINHEIRO.map((s) => (
                <td key={s.chave} className="is-num">{moeda(a[s.chave as ChaveDinheiro])}</td>
              ))}
              <td className="is-num">{NUMERO.format(a.propostas)}</td>
              <td className="is-num">{a.percentual_execucao === null ? "—" : `${(100 * a.percentual_execucao).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

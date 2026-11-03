/**
 * Limites da leitura da camada de locais e a nota do que a medida descreve.
 *
 * - Unidade sem valor fica ausente, fora do ranking e das faixas, nunca com 0. Na medida
 *   da candidata, 0 é real onde ela estava na urna e não teve voto; onde não era
 *   candidata o valor é ausente, e as duas coisas aparecem diferentes.
 * - Confiança do recorte: places-<uf>.json vem dos cadastros de 2022 e 2024 e o TSE
 *   renumera locais entre eleições; quando nada se perde, a tela também diz.
 * - A medida é sempre apuração publicada, nunca intenção de voto.
 */
import { ShieldAlert } from "lucide-react";
import type { PollingModel } from "../../../types/pollingPlaces";
import { formatInteger } from "../../../utils/electorate";
import { nomeDasUnidades, type LeituraDaCamada } from "./leitura.ts";

function semValorNoRecorte(model: PollingModel, leitura: LeituraDaCamada) {
  if (leitura.isCandidate) {
    return `estão fora desta medida: ${leitura.candidateName || "a candidata"} não era candidata ali${model.candidate?.municipal ? ` (ela disputou só em ${model.candidate.scopeLabel})` : ""}. Ficam com valor ausente, fora do ranking e das faixas — nunca com 0 voto, que diria outra coisa.`;
  }
  return leitura.isPartyShare
    ? "não têm nenhum voto apurado: sem denominador não existe percentual, então ficam fora do ranking e das faixas, nunca como 0%."
    : "não têm nenhum voto em partido com nota: ficam sem índice, fora do ranking e das faixas, nunca contados como zero.";
}

function LimitesDaCandidata({ candidate, leitura }: { candidate: NonNullable<PollingModel["candidate"]>; leitura: LeituraDaCamada }) {
  return (
    <>
      <div>
        <strong>
          Onde {leitura.candidateName || "a candidata"} estava na urna e não
          teve voto, o valor é 0 de verdade — a unidade continua no
          ranking, no fim da fila. "Não teve voto aqui" e "não era
          candidata aqui" são coisas diferentes e aparecem diferentes.
        </strong>
      </div>
      <div>
        {candidate.unmatchedPlaceCount > 0 ? (
          <strong>
            {formatInteger(candidate.unmatchedPlaceCount)} dos{" "}
            {formatInteger(candidate.placesInContest)} locais com
            voto dela neste pleito não existem no cadastro de locais de
            votação e ficaram fora do mapa, do ranking e do CSV —{" "}
            {formatInteger(candidate.unmatchedVotes)} de{" "}
            {formatInteger(candidate.votesInContest)} votos dela. O
            cadastro foi montado com os anos mais recentes e o TSE
            renumera locais entre eleições; quanto mais antigo o pleito,
            maior essa perda.
          </strong>
        ) : (
          <strong>
            Todos os{" "}
            {formatInteger(candidate.placesInContest)} locais com
            voto dela neste pleito casaram com o cadastro de locais de
            votação: nenhum voto ficou fora do mapa por local
            desconhecido.
          </strong>
        )}
      </div>
      {candidate.votesWithoutPlace > 0 && (
        <div>
          <strong>
            Outros{" "}
            {formatInteger(candidate.votesWithoutPlace)} votos
            dela não têm local de votação identificado na própria base
            do TSE (voto em trânsito, seção sem local no cadastro
            daquele ano): entram no total dela, nunca em nenhuma bolha.
          </strong>
        </div>
      )}
    </>
  );
}

function LimitesFixos({ model }: { model: PollingModel }) {
  return (
    <>
      <div>
        <strong>
          Mede onde a pessoa VOTA, não onde ela MORA. O local de votação é o
          ponto de urna, não o domicílio do eleitorado.
        </strong>
      </div>
      <div>
        <strong>
          Escola grande atrai eleitorado de vários bairros, e local em divisa
          de bairro ou de município distorce a leitura territorial.
        </strong>
      </div>
      <div>
        <strong>
          O dado é agregado por seção e por local (centenas de eleitores em
          cada um): nunca é voto individual e não permite identificar
          ninguém.
        </strong>
      </div>
      <div>
        <strong>
          {formatInteger(model.placesWithoutCoordinateCount)} locais do
          recorte estão sem coordenada: ficam fora das bolhas do mapa, mas
          contam no bairro, no cálculo e no CSV —{" "}
          {formatInteger(model.electorateWithoutCoordinate)} eleitores.
        </strong>
      </div>
      {model.hiddenBubbleCount > 0 && (
        <div>
          <strong>
            O mapa desenha as {formatInteger(model.bubbles.length)} maiores
            bolhas por eleitorado;{" "}
            {formatInteger(model.hiddenBubbleCount)} ficaram fora do desenho
            para o mapa não travar. Elas continuam no ranking, no resumo e
            no CSV — filtre por município para vê-las no mapa.
          </strong>
        </div>
      )}
    </>
  );
}

export function LimitesDaLeitura({ model, leitura }: { model: PollingModel; leitura: LeituraDaCamada }) {
  return (
    <section className="insight-section" aria-label="Limites desta leitura">
      <div className="section-heading-inline">
        <ShieldAlert size={14} />
        <strong>Limites desta leitura</strong>
      </div>
      <div className="insight-list">
        <LimitesFixos model={model} />
        <div>
          <strong>
            {formatInteger(model.missingValueCount)}{" "}
            {nomeDasUnidades(model)} do
            recorte{" "}
            {semValorNoRecorte(model, leitura)}
          </strong>
        </div>
        {leitura.isCandidate && model.candidate && (
          <LimitesDaCandidata candidate={model.candidate} leitura={leitura} />
        )}
        {leitura.isPartyShare && (
          <div>
            <strong>
              Onde houve apuração e o {model.partyCode || "partido"} não teve
              voto, o valor é 0% de verdade — a unidade continua no ranking,
              no fim da fila. Ausência de apuração e zero voto são coisas
              diferentes e aparecem diferentes.
            </strong>
          </div>
        )}
      </div>
    </section>
  );
}

export function NotaDaMedida({ model, leitura }: { model: PollingModel; leitura: LeituraDaCamada }) {
  return (
    <p className="comparison-note analysis-note">
      {leitura.isCandidate
        ? `Os votos de ${leitura.candidateName || "a candidata"} são apuração publicada do pleito de ${model.candidate?.electionYear ?? ""}, local a local. Descrevem uma eleição que já aconteceu: não são intenção de voto, projeção nem pesquisa eleitoral, e voto de eleições diferentes não se soma.`
        : leitura.isPartyShare
          ? `O percentual descreve como os votos já apurados em cada local se distribuíram entre as siglas${model.partyCode ? `, com o recorte do ${model.partyCode}` : ""}. Não é intenção de voto, projeção nem pesquisa eleitoral.`
          : "O índice descreve como os votos já apurados em cada local se distribuíram entre partidos com nota. Não é intenção de voto, projeção nem pesquisa eleitoral, e não mede a posição de eleitores individuais."}
    </p>
  );
}

"use client";

import { useState } from "react";
import { AnswerButtons, type AnsweredGame } from "./answer-buttons";
import { AnswerCount } from "./answer-count";
import { AnswerQuestion } from "./answer-question";
import { isAsked, isLeagueGame, useIsComing } from "./answerable-game";
import type { CardAnswerFragment } from "./card-answer.generated";

function ownLeagueTeam(game: CardAnswerFragment) {
  const placeId = game.viewerAthlete?.id;
  if (!placeId || !isLeagueGame(game)) return undefined;
  return game.sides.find(({ athletes, cannot }) =>
    [...athletes, ...(cannot ?? [])].some(({ id }) => id === placeId),
  );
}

interface CardAnswerProps {
  game: CardAnswerFragment;
  onAnswered?: (game: AnsweredGame) => void;
}

export function CardAnswer({ game: listedGame, onAnswered }: CardAnswerProps) {
  const [answeredGame, setAnsweredGame] = useState(listedGame);
  const game = answeredGame.revision > listedGame.revision ? answeredGame : listedGame;
  const { count, waitingCount } = game.answers;
  const isViewerAsked = isAsked(game);
  const ownTeam = ownLeagueTeam(game);

  if (!useIsComing(game)) return null;
  if (!isViewerAsked && count.in === 0 && game.places === null) return null;

  return (
    <div className="relative space-y-2 border-t border-border px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        {isViewerAsked ? <AnswerQuestion game={game} /> : null}
        <AnswerCount
          count={ownTeam?.answers ?? count}
          teamName={ownTeam?.name}
          places={game.places}
          waitingCount={waitingCount}
        />
      </div>
      {isViewerAsked ? (
        <AnswerButtons
          game={game}
          onAnswered={(answered) => {
            setAnsweredGame(answered);
            onAnswered?.(answered);
          }}
        />
      ) : null}
    </div>
  );
}

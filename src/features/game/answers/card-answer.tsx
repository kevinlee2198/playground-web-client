"use client";

import { useState } from "react";
import { AnswerButtons } from "./answer-buttons";
import { AnswerCount } from "./answer-count";
import { AnswerQuestion } from "./answer-question";
import { isAsked, useIsComing } from "./answerable-game";
import type { AnswerableGameFragment } from "./answerable-game.generated";

export function CardAnswer({ game: listedGame }: { game: AnswerableGameFragment }) {
  const [answeredGame, setAnsweredGame] = useState(listedGame);
  const game = answeredGame.revision > listedGame.revision ? answeredGame : listedGame;
  const { count, waitingCount } = game.answers;
  const isViewerAsked = isAsked(game);

  if (!useIsComing(game)) return null;
  if (!isViewerAsked && count.in === 0 && game.places === null) return null;

  return (
    <div className="relative space-y-2 border-t border-border px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        {isViewerAsked ? <AnswerQuestion game={game} /> : null}
        <AnswerCount count={count} places={game.places} waitingCount={waitingCount} />
      </div>
      {isViewerAsked ? <AnswerButtons game={game} onAnswered={setAnsweredGame} /> : null}
    </div>
  );
}

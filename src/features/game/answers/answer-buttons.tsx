"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { Button } from "@/components/ui/button";
import { TypographyMuted } from "@/components/ui/typography";
import { GameAnswer } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { useNowByMinute } from "@/hooks/use-now-by-minute";
import { formatLastDayStart, lastDayStart } from "@/lib/game-date";
import { Check } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, type Ref, useRef, useState } from "react";
import { answerGame } from "./answer-game";
import type { AnswerGameMutation } from "./answer-game.generated";
import { isAsked, isFull } from "./answerable-game";
import type { AnswerableGameFragment } from "./answerable-game.generated";

type SavedGame = Extract<
  AnswerGameMutation["answerGame"],
  { __typename: "AnswerGameResponse" }
>["game"];

export type AnsweredGame = AnswerableGameFragment & Pick<SavedGame, "answers">;

interface AnswerButtonsProps {
  game: AnswerableGameFragment;
  onAnswered: (game: SavedGame) => void;
}

export function AnswerButtons({ game, onAnswered }: AnswerButtonsProps) {
  const t = useTranslations("game.answers");
  const [isPending, send] = useChange();
  const [isAskingToGiveUp, setIsAskingToGiveUp] = useState(false);
  const cannotRef = useRef<HTMLButtonElement>(null);

  const answer = game.viewerAthlete?.answer ?? null;
  const isIn = answer === GameAnswer.IN;
  const isOnWaitingList = answer === GameAnswer.WAITING && isFull(game);
  const isOut = answer === GameAnswer.OUT;
  const { waitingCount } = game.answers;
  const isPlaceWanted = isIn && waitingCount > 0;

  if (isAskingToGiveUp && !isPlaceWanted) setIsAskingToGiveUp(false);

  function say(newAnswer: GameAnswer) {
    send(
      (owner) => answerGame(owner, { gameId: game.id, answer: newAnswer, token: game.shareToken }),
      {
        worked: (answered) => {
          setIsAskingToGiveUp(false);
          onAnswered(answered.game);
        },
      },
    );
  }

  function comingLabel() {
    if (isOnWaitingList) return t("onWaitingList");
    return t(isFull(game) && !isIn ? "joinWaitingList" : "in");
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <AnswerButton
          isMarked={isIn || isOnWaitingList}
          isPending={isPending}
          onPress={() => say(GameAnswer.IN)}
        >
          {comingLabel()}
        </AnswerButton>
        {isAsked(game) ? (
          <AnswerButton
            ref={cannotRef}
            isMarked={isOut}
            isPending={isPending}
            onPress={() => (isPlaceWanted ? setIsAskingToGiveUp(true) : say(GameAnswer.OUT))}
          >
            {t("cannot")}
          </AnswerButton>
        ) : null}
      </div>

      <div role="status">
        {answer === GameAnswer.WAITING ? <PlaceInLine game={game} /> : null}
      </div>

      <ChangeQuestion
        open={isAskingToGiveUp}
        onOpenChange={setIsAskingToGiveUp}
        title={t("giveUp.title")}
        description={t("giveUp.description", { count: waitingCount })}
        confirmLabel={t("cannot")}
        onConfirm={() => say(GameAnswer.OUT)}
        isSending={isPending}
        finalFocus={() => cannotRef.current}
      />
    </div>
  );
}

interface AnswerButtonProps {
  ref?: Ref<HTMLButtonElement>;
  isMarked: boolean;
  isPending: boolean;
  onPress: () => void;
  children: ReactNode;
}

function AnswerButton({ ref, isMarked, isPending, onPress, children }: AnswerButtonProps) {
  return (
    <Button
      ref={ref}
      variant={isMarked ? "default" : "outline"}
      aria-pressed={isMarked}
      onClick={isMarked ? undefined : onPress}
      disabled={isPending}
      focusableWhenDisabled
      className="min-h-11 flex-1 px-4 sm:flex-none"
    >
      {isMarked ? <Check data-icon="inline-start" aria-hidden="true" /> : null}
      {children}
    </Button>
  );
}

function PlaceInLine({ game }: { game: AnswerableGameFragment }) {
  const t = useTranslations("game.answers.line");
  const format = useFormatter();
  const now = useNowByMinute();
  const position = game.viewerAthlete?.waitingPosition;

  function whatHappensNext() {
    if (!isFull(game)) return t("placeFree");
    if (lastDayStart(game.startDate) <= now) return t("onTheLastDay");
    return t("beforeTheLastDay", { time: formatLastDayStart(format, game) });
  }

  return (
    <TypographyMuted className="text-pretty">
      {position ? `${t("position", { position })} ` : null}
      {whatHappensNext()}
    </TypographyMuted>
  );
}

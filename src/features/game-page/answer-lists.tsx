"use client";

import { LoadError } from "@/components/playground/load-error";
import { LoadMore } from "@/components/playground/load-more";
import { Button } from "@/components/ui/button";
import { LoadingStatus } from "@/components/ui/loading-status";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { isFull } from "@/features/game/answers/answerable-game";
import type { GameAthleteFragment, GameDetailFragment } from "@/features/game/game-detail.generated";
import { ownAthlete } from "@/features/game/own-athlete";
import type { NotAnsweredQuery } from "@/features/game-page/reads/not-answered.generated";
import { removeAthletes } from "@/features/game-page/participant-actions";
import { readNotAnswered } from "@/features/game-page/reads/read-not-answered";
import type { HasNumbers } from "@/features/stats/stats-grid/use-stats-store";
import { ParticipationType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { useFirstPage } from "@/hooks/use-first-page";
import { useNextPages } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";
import { type ReactNode, useId } from "react";
import { type AthleteOptions, AthleteRows, type AthleteRowsContext } from "./athlete-rows";
import { focusParticipantsTitle } from "./participants-title";

type NotAnsweredPage = NonNullable<
  NonNullable<NotAnsweredQuery["game"]>["answers"]["notAnswered"]
>;

interface AnswerListsProps {
  game: GameDetailFragment;
  isComing: boolean;
  currentUserId: string | null;
  hasNumbers: HasNumbers;
}

export function AnswerLists({ game, isComing, currentUserId, hasNumbers }: AnswerListsProps) {
  const t = useTranslations("game.answers");
  const tParticipants = useTranslations("game.participants");
  const change = useChange();
  const { sides, answers, canAddParticipants } = game;
  const isTeamBased = game.participationType === ParticipationType.TEAM;
  const teams = isTeamBased ? sides : [];
  const canPutIn = canAddParticipants && !isFull(game);
  const rowProps = { gameId: game.id, isComing, currentUserId, hasNumbers, change };

  const [isPending, send] = change;
  const ownPlace = ownAthlete([{ athletes: answers.withoutSide }], currentUserId);

  function leave(athleteId: string): void {
    send((owner) => removeAthletes(owner, { gameId: game.id, athleteIds: [athleteId] }), {
      worked: focusParticipantsTitle,
    });
  }

  const canTakeOff = ({ broughtByViewer }: GameAthleteFragment) =>
    canAddParticipants || broughtByViewer;

  const lists = [
    {
      title: t(teams.length > 0 ? "lists.withoutTeam" : "lists.in"),
      athletes: answers.withoutSide,
      optionsOf: (athlete: GameAthleteFragment): AthleteOptions => ({
        teamsToMoveTo: canAddParticipants ? teams : [],
        canTakeOff: canTakeOff(athlete),
      }),
    },
    {
      title: t("lists.waiting"),
      athletes: (isComing && answers.waiting) || [],
      optionsOf: (athlete: GameAthleteFragment): AthleteOptions => ({
        canPutIn,
        canTakeOff: canTakeOff(athlete),
      }),
      isOrdered: true,
    },
    {
      title: t("cannot"),
      athletes: (isComing && answers.cannot) || [],
      optionsOf: (): AthleteOptions => ({}),
    },
  ].filter(({ athletes }) => athletes.length > 0);

  const isNobodyIn = isComing && sides.length === 0 && answers.withoutSide.length === 0;

  return (
    <>
      {isNobodyIn ? (
        <TypographyMuted className="py-6 text-center">
          {t(game.canAnswer ? "lists.beTheFirst" : "lists.nobody")}
        </TypographyMuted>
      ) : null}
      {lists.map(({ title, ...list }) => (
        <AnswerList key={title} title={title}>
          <AthleteRows {...list} {...rowProps} />
        </AnswerList>
      ))}
      {ownPlace && game.canLeave && !isComing ? (
        <div className="mt-2 flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => leave(ownPlace.id)}
            disabled={isPending}
            className="min-h-11"
          >
            {tParticipants("leaveGame")}
          </Button>
        </div>
      ) : null}
      {isComing && game.group && answers.count.notAnswered ? (
        <NotAnswered revision={game.revision} canPutIn={canPutIn} {...rowProps} />
      ) : null}
    </>
  );
}

interface AnswerListProps {
  title: string;
  titleId?: string;
  children: ReactNode;
}

function AnswerList({ title, titleId, children }: AnswerListProps) {
  const ownId = useId();
  const id = titleId ?? ownId;

  return (
    <section aria-labelledby={id} className="mt-4 rounded-2xl bg-card px-4 py-4 shadow-card">
      <TypographySmall as="h3" id={id} className="font-bold">
        {title}
      </TypographySmall>
      {children}
    </section>
  );
}

interface NotAnsweredProps extends AthleteRowsContext {
  revision: number;
  canPutIn: boolean;
}

function NotAnswered({ revision, ...props }: NotAnsweredProps) {
  const t = useTranslations();
  const titleId = useId();
  const { firstPage, failure, isReadingAgain, readAgain } = useFirstPage(
    (signal) => readNotAnswered({ gameId: props.gameId }, signal),
    revision,
  );

  return (
    <AnswerList title={t("game.answers.lists.notAnswered")} titleId={titleId}>
      <LoadingStatus
        loading={!firstPage && !failure}
        label={t("common.pending.loading")}
        className="py-4"
      />
      {failure ? (
        <LoadError
          headingId={titleId}
          onRetry={readAgain}
          isLoading={isReadingAgain}
          failure={failure}
          className="py-4"
        />
      ) : null}
      {firstPage && !failure ? (
        <NotAnsweredPages firstPage={firstPage} titleId={titleId} {...props} />
      ) : null}
    </AnswerList>
  );
}

function NotAnsweredPages({
  firstPage,
  titleId,
  canPutIn,
  ...rowProps
}: Omit<NotAnsweredProps, "revision"> & { firstPage: NotAnsweredPage; titleId: string }) {
  const { edges, hasNextPage, isPending, failure, loadNextPage } = useNextPages(
    firstPage,
    (after) => readNotAnswered({ gameId: rowProps.gameId, after }),
  );

  return (
    <>
      <AthleteRows
        athletes={edges.map(({ node }) => node)}
        optionsOf={() => ({ canPutIn })}
        {...rowProps}
      />
      {hasNextPage ? (
        <LoadMore
          headingId={titleId}
          onLoadMore={loadNextPage}
          isLoading={isPending}
          failure={failure}
          className="pt-2"
        />
      ) : null}
    </>
  );
}

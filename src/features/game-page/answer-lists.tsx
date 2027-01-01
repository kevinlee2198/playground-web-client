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
  const { sides, answers, canAddParticipants, canManageSides } = game;
  const isTeamBased = game.participationType === ParticipationType.TEAM;
  const teams = isTeamBased ? sides : [];
  const canPutIn = canAddParticipants && !isFull(game);
  const isLogged = game.recording !== null;
  const rowProps = { gameId: game.id, isComing, isLogged, currentUserId, hasNumbers, change };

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
        teamsToMoveTo: canManageSides ? teams : [],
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

  const notAnsweredTitleId = useId();
  const asked = answers.asked ?? [];
  const hasSilentMembers =
    game.group !== null && (answers.count.notAnswered ?? 0) > asked.length;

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
      {isComing && (asked.length > 0 || hasSilentMembers) ? (
        <AnswerList title={t("lists.notAnswered")} titleId={notAnsweredTitleId}>
          {asked.length > 0 ? (
            <AthleteRows athletes={asked} optionsOf={() => ({ canPutIn })} {...rowProps} />
          ) : null}
          {hasSilentMembers ? (
            <SilentMembers
              revision={game.revision}
              titleId={notAnsweredTitleId}
              canPutIn={canPutIn}
              {...rowProps}
            />
          ) : null}
        </AnswerList>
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

interface SilentMembersProps extends AthleteRowsContext {
  revision: number;
  titleId: string;
  canPutIn: boolean;
}

function SilentMembers({ revision, titleId, ...props }: SilentMembersProps) {
  const t = useTranslations("common.pending");
  const { firstPage, failure, isReadingAgain, readAgain } = useFirstPage(
    (signal) => readNotAnswered({ gameId: props.gameId }, signal),
    revision,
  );

  return (
    <>
      <LoadingStatus
        loading={!firstPage && !failure}
        label={t("loading")}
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
        <SilentMemberPages firstPage={firstPage} titleId={titleId} {...props} />
      ) : null}
    </>
  );
}

function SilentMemberPages({
  firstPage,
  titleId,
  canPutIn,
  ...rowProps
}: Omit<SilentMembersProps, "revision"> & { firstPage: NotAnsweredPage }) {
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

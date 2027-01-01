"use client";

import { LoadError } from "@/components/playground/load-error";
import { LoadMore } from "@/components/playground/load-more";
import { personName } from "@/components/playground/person";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  TypographyBlockquote,
  TypographyMuted,
  TypographyP,
} from "@/components/ui/typography";
import type { GameChangeFragment } from "@/features/game-page/reads/game-changes.generated";
import { readGameChanges } from "@/features/game-page/reads/read-game-changes";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import { GameChangeKind } from "@/graphql/enums.generated";
import { useFirstPage } from "@/hooks/use-first-page";
import { useFormatForViewer } from "@/hooks/use-format-for-viewer";
import { type Page, useNextPages } from "@/hooks/use-next-pages";
import { History } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useId } from "react";

interface GameChangesProps {
  game: GameDetailFragment;
}

interface ChangeListProps extends GameChangesProps {
  titleId: string;
}

export function GameChanges({ game }: GameChangesProps) {
  const t = useTranslations("game.result.changes");
  const titleId = useId();

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" className="min-h-11" />}>
        <History data-icon="inline-start" aria-hidden="true" />
        {t("title")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle id={titleId}>{t("title")}</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[60dvh]">
          <ChangeList game={game} titleId={titleId} />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function ChangeList({ game, titleId }: ChangeListProps) {
  const t = useTranslations();
  const { firstPage, failure, isReadingAgain, readAgain } = useFirstPage(
    (signal) => readGameChanges({ gameId: game.id }, signal),
    game.revision,
  );
  const isEmpty = firstPage?.edges.length === 0;

  return (
    <>
      <LoadingStatus
        loading={!firstPage && !failure}
        label={t("common.pending.loading")}
        className="py-8"
      />
      {failure ? (
        <LoadError
          headingId={titleId}
          onRetry={readAgain}
          isLoading={isReadingAgain}
          failure={failure}
        />
      ) : null}
      <div aria-live="polite">
        {isEmpty && !failure ? (
          <Empty className="border-none py-8">
            <EmptyHeader>
              <EmptyDescription>{t("game.result.changes.empty")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}
      </div>
      {firstPage && !isEmpty && !failure ? (
        <ChangePages firstPage={firstPage} game={game} titleId={titleId} />
      ) : null}
    </>
  );
}

function changeEntryId(changeId: string): string {
  return `change-${changeId}`;
}

function ChangePages({
  firstPage,
  game,
  titleId,
}: ChangeListProps & { firstPage: Page<{ node: GameChangeFragment }> }) {
  const { edges, hasNextPage, isPending, failure, loadNextPage } = useNextPages(
    firstPage,
    (after) => readGameChanges({ gameId: game.id, after }),
  );
  const lastChange = edges.at(-1)?.node;

  return (
    <>
      <ul className="divide-y">
        {edges.map(({ node }) => (
          <ChangeEntry key={node.id} change={node} game={game} />
        ))}
      </ul>
      {hasNextPage ? (
        <LoadMore
          headingId={lastChange ? changeEntryId(lastChange.id) : titleId}
          onLoadMore={loadNextPage}
          isLoading={isPending}
          failure={failure}
          className="py-3"
        />
      ) : null}
    </>
  );
}

function scoreText(totals: (number | null)[] | null): string | null {
  return totals?.every((total) => total !== null) ? totals.join("–") : null;
}

function ChangeEntry({ change, game }: GameChangesProps & { change: GameChangeFragment }) {
  const t = useTranslations();
  const tLine = useTranslations("game.result.changes.line");
  const format = useFormatForViewer();

  const { by, changedAt, note } = change;
  const before = scoreText(change.scoreBefore);
  const after = scoreText(change.scoreAfter);
  const winner = game.sides.find(({ id }) => id === change.winnerSide?.id);

  function renderLine(): ReactNode {
    const person = {
      hasName: by ? "yes" : "no",
      name: by ? personName(by, t) : "",
      who: (chunks: ReactNode) => <strong className="font-semibold">{chunks}</strong>,
    };
    const score = after ?? t("game.result.changes.someScore");
    const earlier = {
      hasBefore: before && before !== after ? "yes" : "no",
      before: before ?? "",
    };
    const won = {
      hasWinner: winner ? "yes" : "no",
      winner: winner ? sideName(winner, game.participationType, t) : "",
    };

    switch (change.action) {
      case GameChangeKind.RESULT_SENT:
        return tLine.rich("RESULT_SENT", { ...person, score, ...earlier });
      case GameChangeKind.RESULT_OBJECTED:
        return tLine.rich("RESULT_OBJECTED", person);
      case GameChangeKind.RESULT_TAKEN_BACK:
        return tLine.rich("RESULT_TAKEN_BACK", person);
      case GameChangeKind.RESULT_CONFIRMED:
        return tLine.rich("RESULT_CONFIRMED", { ...person, score });
      case GameChangeKind.RESULT_REOPENED:
        return tLine.rich("RESULT_REOPENED", person);
      case GameChangeKind.SCORE_SET:
        return tLine.rich("SCORE_SET", { ...person, score, ...earlier });
      case GameChangeKind.WINNER_STATED:
        return tLine.rich("WINNER_STATED", { ...person, ...won, ...earlier });
      case GameChangeKind.GAME_FORFEITED:
        return tLine.rich("GAME_FORFEITED", { ...person, ...won });
      case GameChangeKind.KIND_CHANGED:
        return tLine.rich("KIND_CHANGED", person);
      default:
        return tLine.rich("other", person);
    }
  }

  return (
    <li id={changeEntryId(change.id)} className="py-3 first:pt-0">
      <TypographyP className="leading-6">
        {renderLine()}
      </TypographyP>
      {note ? (
        <TypographyBlockquote className="mt-1 pl-3 whitespace-pre-line">
          {note}
        </TypographyBlockquote>
      ) : null}
      <TypographyMuted>
        <time dateTime={changedAt}>
          {format(new Date(changedAt), { dateStyle: "medium", timeStyle: "short" })}
        </time>
      </TypographyMuted>
    </li>
  );
}

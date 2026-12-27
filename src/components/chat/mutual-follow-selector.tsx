"use client";

import type { MutualFollowsQuery } from "@/app/api/read/mutual-follows/mutual-follows.generated";
import { readMutualFollows } from "@/app/api/read/mutual-follows/read-mutual-follows";
import { EndOfList } from "@/components/playground/end-of-list";
import { LoadError } from "@/components/playground/load-error";
import { FollowButton } from "@/components/profile/follow-button";
import { ChosenPeople } from "@/components/search/chosen-people";
import { PeopleSearch } from "@/components/search/people-search";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { UserAvatar } from "@/components/ui/user-avatar";
import type { UserRefFragment } from "@/graphql/user.generated";
import { useNextPages } from "@/hooks/use-next-pages";
import { useSearchResults } from "@/hooks/use-search-results";
import { CHAT_PEOPLE_AT_ONCE_MAX } from "@/lib/constants";
import { useTranslations } from "next-intl";
import {
  type Dispatch,
  type ReactNode,
  type Ref,
  type SetStateAction,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

export type ChosenPerson = Pick<UserRefFragment, "id" | "displayName">;

type Person = UserRefFragment | UserSearchResultFragment;

export interface MutualFollowSelectorHandle {
  readAgain: () => void;
}

interface MutualFollowSelectorProps {
  chosen: ChosenPerson[];
  onChosenChange: Dispatch<SetStateAction<ChosenPerson[]>>;
  memberUserIds?: string[];
  handleRef?: Ref<MutualFollowSelectorHandle>;
}

async function noLongerMutual(people: ChosenPerson[]): Promise<Set<string>> {
  const missing = new Set(people.map(({ id }) => id));
  let after: string | null = null;
  do {
    const result = await readMutualFollows({ after });
    if (result.kind !== "loaded") return new Set();
    const { edges, pageInfo }: MutualFollowsPage = result.data;
    edges.forEach(({ node }) => missing.delete(node.id));
    after = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (after && missing.size > 0);
  return missing;
}

export function MutualFollowSelector({
  chosen,
  onChosenChange,
  memberUserIds = [],
  handleRef,
}: MutualFollowSelectorProps) {
  const t = useTranslations("chat");
  const [text, setText] = useState("");
  const search = useSearchResults(text, 20);
  const searchBoxRef = useRef<HTMLInputElement>(null);
  const [listReading, setListReading] = useState(0);
  const isFull = chosen.length >= CHAT_PEOPLE_AT_ONCE_MAX;

  useImperativeHandle(handleRef, () => ({
    readAgain() {
      search.searchAgain();
      setListReading((count) => count + 1);
      void noLongerMutual(chosen).then((gone) =>
        onChosenChange((people) => people.filter(({ id }) => !gone.has(id))),
      );
    },
  }));

  function focusSearchBox() {
    searchBoxRef.current?.focus();
  }

  function remove(userId: string) {
    onChosenChange(chosen.filter(({ id }) => id !== userId));
  }

  function renderPerson(user: Person) {
    if (memberUserIds.includes(user.id)) {
      return (
        <div className="flex items-center gap-3 rounded-md p-2">
          <PersonName user={user} />
          <Badge variant="secondary">{t("members.role.MEMBER")}</Badge>
        </div>
      );
    }

    const isFromMutualFollows = !("viewerFollowsUser" in user);
    if (isFromMutualFollows || (user.viewerFollowsUser && user.userFollowsViewer)) {
      const isChosen = chosen.some(({ id }) => id === user.id);
      return (
        <label className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-accent">
          <Checkbox
            checked={isChosen}
            disabled={isFull && !isChosen}
            onCheckedChange={(checked) =>
              checked ? onChosenChange([...chosen, user]) : remove(user.id)
            }
          />
          <PersonName user={user} />
        </label>
      );
    }

    return (
      <div className="flex items-center gap-3 rounded-md p-2 opacity-60">
        <PersonName user={user}>
          <TypographyMuted className="mt-0.5 text-xs">
            {t("mutualFollowRequired")}
          </TypographyMuted>
        </PersonName>
        <FollowButton
          userId={user.id}
          displayName={user.displayName}
          initialViewerFollowsUser={user.viewerFollowsUser ?? false}
          initialViewerSentFollowRequest={user.viewerSentFollowRequest}
          onFollowChange={(change) => {
            if (change.type !== "followed") return;
            search.searchAgain();
            focusSearchBox();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ChosenPeople
        people={chosen.map(({ id, displayName }) => ({ id, name: displayName }))}
        onRemove={(userId) => {
          remove(userId);
          focusSearchBox();
        }}
      />
      <PeopleSearch text={text} search={search} renderPerson={renderPerson}>
        <div className="space-y-3">
          <Input
            ref={searchBoxRef}
            placeholder={t("searchPeople")}
            aria-label={t("searchPeople")}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <div>
            <TypographyMuted>{t("selectedCount", { count: chosen.length })}</TypographyMuted>
            <div role="status">
              {isFull ? (
                <TypographyMuted>
                  {t("mostPeopleAtOnce", { limit: String(CHAT_PEOPLE_AT_ONCE_MAX) })}
                </TypographyMuted>
              ) : null}
            </div>
          </div>
        </div>
      </PeopleSearch>
      {text.trim() ? null : <MutualFollows key={listReading} renderPerson={renderPerson} />}
    </div>
  );
}

function PersonName({ user, children }: { user: Person; children?: ReactNode }) {
  return (
    <>
      <UserAvatar user={user} size="sm" />
      <div className="min-w-0 flex-1">
        <TypographySmall className="block truncate">{user.displayName}</TypographySmall>
        <TypographyMuted className="truncate">@{user.username}</TypographyMuted>
        {children}
      </div>
    </>
  );
}

type MutualFollowsPage = MutualFollowsQuery["mutualFollows"];

interface MutualFollowsProps {
  renderPerson: (user: UserRefFragment) => ReactNode;
}

function MutualFollows({ renderPerson }: MutualFollowsProps) {
  const t = useTranslations("common");
  const listId = useId();
  const [firstPage, setFirstPage] = useState<MutualFollowsPage | null>(null);
  const [failure, setFailure] = useState<"signIn" | "failed" | null>(null);
  const [isReadingAgain, setIsReadingAgain] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const reading = new AbortController();
    void readMutualFollows({}, reading.signal).then((result) => {
      if (reading.signal.aborted) return;
      setIsReadingAgain(false);
      if (result.kind === "loaded") {
        setFirstPage(result.data);
        setFailure(null);
      } else {
        setFailure(result.kind === "signIn" ? "signIn" : "failed");
      }
    });
    return () => reading.abort();
  }, [attempt]);

  function readAgain() {
    setIsReadingAgain(true);
    setAttempt((count) => count + 1);
  }

  return (
    <div id={listId}>
      <LoadingStatus
        loading={!firstPage && !failure}
        label={t("pending.loading")}
        size="lg"
        className="py-8"
      />
      {failure ? (
        <LoadError
          headingId={listId}
          onRetry={readAgain}
          isLoading={isReadingAgain}
          failure={failure}
        />
      ) : null}
      {firstPage ? (
        <MutualFollowPages firstPage={firstPage} listId={listId} renderPerson={renderPerson} />
      ) : null}
    </div>
  );
}

function MutualFollowPages({
  firstPage,
  listId,
  renderPerson,
}: MutualFollowsProps & { firstPage: MutualFollowsPage; listId: string }) {
  const t = useTranslations("chat");
  const { edges, ...endOfList } = useNextPages(firstPage, (after) => readMutualFollows({ after }));
  const rowId = (userId: string) => `${listId}-${userId}`;
  const lastPerson = edges.at(-1)?.node;

  if (!lastPerson && !endOfList.hasNextPage) {
    return (
      <Empty className="border-none py-8">
        <EmptyHeader>
          <EmptyDescription>{t("noMutualFollows")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <ScrollArea className="max-h-[300px]">
      <ul className="space-y-2">
        {edges.map(({ node }) => (
          <li key={node.id} id={rowId(node.id)}>
            {renderPerson(node)}
          </li>
        ))}
      </ul>
      {endOfList.hasNextPage ? (
        <EndOfList {...endOfList} headingId={lastPerson ? rowId(lastPerson.id) : listId} />
      ) : null}
    </ScrollArea>
  );
}

"use client";

import { loadMutualFollows } from "@/app/[locale]/chat/actions";
import { getInitials } from "@/components/ui/user-avatar";
import { FollowButton } from "@/components/profile/follow-button";
import { searchUsers } from "@/components/search/actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { useDebounce } from "@/hooks/use-debounce";
import type { Edge } from "@/lib/graphql-connection";
import type { MutualFollowUser } from "@/lib/types/chat";
import type { UserSearchNode } from "@/lib/types/user";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

interface MutualFollowSelectorProps {
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  excludeUserIds?: string[];
  currentUserId: string;
}

export function MutualFollowSelector({
  selectedIds,
  onSelectionChange,
  excludeUserIds = [],
  currentUserId,
}: MutualFollowSelectorProps) {
  const t = useTranslations("chat");
  const tCommon = useTranslations("common");

  const [mutualFollows, setMutualFollows] = useState<MutualFollowUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebounce(searchQuery, 300);

  const [serverResults, setServerResults] = useState<UserSearchNode[] | null>(
    null,
  );

  const fetchMutualFollows = useCallback(
    () =>
      loadMutualFollows(50)
        .then((result) => {
          if (result) {
            setMutualFollows(
              result.edges.map((edge: Edge<MutualFollowUser>) => edge.node),
            );
          }
        })
        .catch((error: unknown) => {
          console.error("Failed to load mutual follows:", error);
        })
        .finally(() => setIsLoading(false)),
    [],
  );

  useEffect(() => {
    fetchMutualFollows();
  }, [fetchMutualFollows]);

  const refetchMutualFollows = () => {
    setIsLoading(true);
    fetchMutualFollows();
  };

  const filteredMutualFollows = useMemo(() => {
    return mutualFollows.filter((user) => {
      if (user.id === currentUserId) return false;
      if (excludeUserIds.includes(user.id)) return false;
      if (debouncedQuery.trim()) {
        const q = debouncedQuery.toLowerCase();
        return (
          user.displayName.toLowerCase().includes(q) ||
          user.username.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [mutualFollows, debouncedQuery, excludeUserIds, currentUserId]);

  const mutualFollowIds = useMemo(
    () => new Set(mutualFollows.map((u) => u.id)),
    [mutualFollows],
  );

  const serverQuery = debouncedQuery.trim();
  const [resultsQuery, setResultsQuery] = useState(serverQuery);
  if (serverQuery !== resultsQuery) {
    setResultsQuery(serverQuery);
    setServerResults(null);
  }

  const shouldSearchServer =
    serverQuery.length > 0 && filteredMutualFollows.length === 0;
  const isSearching = shouldSearchServer && serverResults === null;
  const searchResults = shouldSearchServer ? serverResults : null;

  useEffect(() => {
    if (!shouldSearchServer) return;

    let cancelled = false;

    async function runSearch() {
      let results: UserSearchNode[] = [];
      try {
        const result = await searchUsers(serverQuery, 20);
        if (result.success && result.edges) {
          results = result.edges.map((e) => e.node);
        }
      } catch (error) {
        console.error("Search failed:", error);
      }
      if (!cancelled) setServerResults(results);
    }

    runSearch();

    return () => {
      cancelled = true;
    };
  }, [shouldSearchServer, serverQuery]);

  const nonMutualSearchResults = useMemo(
    () =>
      (searchResults ?? []).filter(
        (u) =>
          !mutualFollowIds.has(u.id) &&
          !excludeUserIds.includes(u.id) &&
          u.id !== currentUserId,
      ),
    [searchResults, mutualFollowIds, excludeUserIds, currentUserId],
  );

  const handleToggle = useCallback(
    (userId: string) => {
      if (selectedIds.includes(userId)) {
        onSelectionChange(selectedIds.filter((id) => id !== userId));
      } else {
        onSelectionChange([...selectedIds, userId]);
      }
    },
    [selectedIds, onSelectionChange],
  );

  const showEmpty = mutualFollows.length === 0 && !searchQuery.trim();
  const hasClientResults = filteredMutualFollows.length > 0;
  const hasServerResults = nonMutualSearchResults.length > 0;
  const noResults =
    debouncedQuery.trim().length > 0 &&
    !isSearching &&
    !hasClientResults &&
    !hasServerResults;

  function renderContent(): React.ReactNode {
    if (isLoading) return null;

    if (showEmpty) {
      return (
        <Empty className="border-none py-8">
          <EmptyHeader>
            <EmptyDescription>{t("noMutualFollows")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      );
    }

    return (
      <div className="space-y-3">
        <Input
          placeholder={t("searchPeople")}
          aria-label={t("searchPeople")}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />

        <TypographyMuted>
          {t("selectedCount", { count: selectedIds.length })}
        </TypographyMuted>

        <ScrollArea className="h-[300px]">
          <LoadingStatus
            loading={isSearching}
            label={tCommon("pending.searching")}
            className="py-4"
          />
          <div className="space-y-2">
            {filteredMutualFollows.map((user) => (
              <MutualFollowItem
                key={user.id}
                user={user}
                isSelected={selectedIds.includes(user.id)}
                onToggle={handleToggle}
              />
            ))}

            {!isSearching &&
              nonMutualSearchResults.map((user) => (
                <NonMutualSearchResultItem key={user.id} user={user} onFollowSuccess={refetchMutualFollows} />
              ))}

            {noResults && (
              <Empty className="border-none py-8">
                <EmptyHeader>
                  <EmptyDescription>{t("noPeopleFound")}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </div>
        </ScrollArea>
      </div>
    );
  }

  return (
    <div>
      <LoadingStatus
        loading={isLoading}
        label={tCommon("pending.loading")}
        size="lg"
        className="py-8"
      />
      {renderContent()}
    </div>
  );
}

interface MutualFollowItemProps {
  user: MutualFollowUser;
  isSelected: boolean;
  onToggle: (userId: string) => void;
}

function MutualFollowItem({ user, isSelected, onToggle }: MutualFollowItemProps) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-accent">
      <Checkbox
        checked={isSelected}
        onCheckedChange={() => onToggle(user.id)}
      />
      <Avatar size="sm">
        {user.profilePicture?.thumbnailUrl ? (
          <AvatarImage
            src={user.profilePicture.thumbnailUrl}
            alt={user.displayName}
          />
        ) : null}
        <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <TypographySmall className="block truncate">
          {user.displayName}
        </TypographySmall>
        <TypographyMuted className="truncate">@{user.username}</TypographyMuted>
      </div>
    </label>
  );
}

interface NonMutualSearchResultItemProps {
  user: UserSearchNode;
  onFollowSuccess: () => void;
}

function NonMutualSearchResultItem({ user, onFollowSuccess }: NonMutualSearchResultItemProps) {
  const t = useTranslations("chat");

  return (
    <div className="flex items-center gap-3 rounded-md p-2 opacity-60">
      <Avatar size="sm">
        <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <TypographySmall className="block truncate">
          {user.displayName}
        </TypographySmall>
        <TypographyMuted className="truncate">@{user.username}</TypographyMuted>
        <TypographyMuted className="mt-0.5 truncate text-xs">
          {t("mutualFollowRequired")}
        </TypographyMuted>
      </div>
      <FollowButton
        userId={user.id}
        displayName={user.displayName}
        initialViewerFollowsUser={user.viewerFollowsUser ?? false}
        onFollowChange={(change) => {
          if (change.type === "followed") onFollowSuccess();
        }}
      />
    </div>
  );
}

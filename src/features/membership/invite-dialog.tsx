"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { TypographyMuted } from "@/components/ui/typography";
import { ChosenPeople } from "@/features/search/chosen-people";
import { FoundPerson } from "@/features/search/found-person";
import { PeopleSearch } from "@/features/search/people-search";
import { useSearchResults } from "@/features/search/use-search-results";
import type { UserSearchResultFragment } from "@/features/search/user-search-result.generated";
import type { CommunityRefInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { getFullName } from "@/lib/utils";
import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { inviteMembers } from "./actions";

const MOST_AT_ONCE = 60;

interface InviteDialogProps {
  community: CommunityRefInput;
  open: boolean;
  onClose: () => void;
}

export function InviteDialog({ community, open, onClose }: InviteDialogProps) {
  const t = useTranslations("invitations");
  const change = useChange();
  const [isSending] = change;

  return (
    <Dialog open={open} onOpenChange={isSending ? undefined : onClose} disablePointerDismissal>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("inviteUsers")}</DialogTitle>
        </DialogHeader>
        <InvitePanel community={community} change={change} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function InvitePanel({
  community,
  change: [isSending, send],
  onClose,
}: {
  community: CommunityRefInput;
  change: ReturnType<typeof useChange>;
  onClose: () => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const [chosen, setChosen] = useState<UserSearchResultFragment[]>([]);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const search = useSearchResults(text, 10);
  const searchBoxRef = useRef<HTMLInputElement>(null);

  function choose(user: UserSearchResultFragment) {
    setChosen([...chosen, user]);
    setProblem("");
    setText("");
    searchBoxRef.current?.focus();
  }

  function invite() {
    send((owner) => inviteMembers(owner, community, chosen.map(({ id }) => id)), {
      worked: ({ notInvited }) => {
        if (notInvited.length === 0) {
          toast.add({ title: t("invitations.invited"), type: "success" });
          return onClose();
        }
        const names = chosen.filter(({ id }) => notInvited.includes(id)).map(getFullName);
        setProblem(t("invitations.notInvited", { names: format.list(names) }));
        setChosen([]);
        searchBoxRef.current?.focus();
      },
      input: () => setProblem(t("chat.mostPeopleAtOnce", { limit: String(MOST_AT_ONCE) })),
    });
  }

  return (
    <div className="space-y-4">
      <ChosenPeople
        people={chosen.map((user) => ({ id: user.id, name: getFullName(user) }))}
        onRemove={(userId) => setChosen(chosen.filter(({ id }) => id !== userId))}
      />
      <PeopleSearch
        text={text}
        search={search}
        renderPerson={(user) => (
          <FoundPerson
            name={getFullName(user)}
            username={user.username}
            takenAs={chosen.some(({ id }) => id === user.id) ? t("search.chosen") : null}
            onChoose={() => choose(user)}
          />
        )}
      >
        <Input
          ref={searchBoxRef}
          placeholder={t("invitations.searchPlaceholder")}
          aria-label={t("invitations.searchPlaceholder")}
          value={text}
          onChange={({ target }) => setText(target.value)}
        />
      </PeopleSearch>
      <Button
        onClick={invite}
        disabled={chosen.length === 0 || isSending}
        focusableWhenDisabled
        className="min-h-11 w-full"
      >
        {t(isSending ? "common.pending.sending" : "invitations.sendInvitations")}
      </Button>
      <div role="status">
        {problem ? <TypographyMuted className="wrap-anywhere">{problem}</TypographyMuted> : null}
      </div>
    </div>
  );
}

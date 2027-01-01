import { ChangeQuestion } from "@/components/playground/change-question";
import { Person, personName } from "@/components/playground/person";
import { Button } from "@/components/ui/button";
import { TypographySmall } from "@/components/ui/typography";
import { useChange } from "@/hooks/use-change";
import { focusableHeading } from "@/lib/focus-heading";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { setAlwaysIn } from "./actions";
import type { WeeklyGameFragment } from "./weekly-game.generated";

interface RegularsProps {
  weeklyGame: Pick<WeeklyGameFragment, "id" | "regulars">;
  titleId: string;
}

export function Regulars({ weeklyGame: { id, regulars }, titleId }: RegularsProps) {
  const t = useTranslations();
  const [isSaving, send] = useChange();
  const [isAsking, setIsAsking] = useState(false);
  const [asked, setAsked] = useState({ memberId: "", name: "" });
  const listId = `regulars-${id}`;
  const buttonId = (memberId: string) => `end-always-in-${id}-${memberId}`;

  return (
    <>
      {regulars.length > 0 ? (
        <div className="space-y-2">
          <TypographySmall as="h4" id={listId}>
            {t("groups.weekly.alwaysIn.who")}
          </TypographySmall>
          <ul aria-labelledby={listId} className="space-y-1">
            {regulars.map(({ id: memberId, person }) => {
              const name = personName(person, t);
              return (
                <li key={memberId} className="flex min-h-11 items-center gap-3">
                  <Person person={person} />
                  <Button
                    id={buttonId(memberId)}
                    variant="ghost"
                    size="icon"
                    aria-label={t("common.actions.removePerson", { name })}
                    className="-mr-2 ml-auto min-h-11 min-w-11"
                    onClick={() => {
                      setAsked({ memberId, name });
                      setIsAsking(true);
                    }}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <ChangeQuestion
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t("groups.weekly.alwaysIn.endTitle", { name: asked.name })}
        description={t("groups.weekly.alwaysIn.endDescription")}
        confirmLabel={t("common.actions.remove")}
        confirmVariant="destructive"
        onConfirm={() =>
          send(
            (owner) =>
              setAlwaysIn(owner, { seriesId: id, alwaysIn: false, memberId: asked.memberId }),
            { worked: () => setIsAsking(false) },
          )
        }
        isSending={isSaving}
        finalFocus={() =>
          document.getElementById(buttonId(asked.memberId)) ?? focusableHeading(titleId)
        }
      />
    </>
  );
}

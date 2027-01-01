import { ChoiceCardRadioGroup } from "@/components/playground/choice-card-radio-group";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { StatEntryMode } from "@/graphql/enums.generated";
import type { useChange } from "@/hooks/use-change";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { updateLeague } from "./actions";

const MODES = [StatEntryMode.MANAGER_ONLY, StatEntryMode.SELF_REPORT, StatEntryMode.OPEN];

interface NumbersFormProps {
  leagueId: string;
  mode: StatEntryMode;
  change: ReturnType<typeof useChange>;
  onClose: () => void;
}

interface NumbersDialogProps extends NumbersFormProps {
  open: boolean;
  finalFocus: () => HTMLElement | null;
}

export function NumbersDialog({ open, finalFocus, ...form }: NumbersDialogProps) {
  const t = useTranslations("leagues.numbers");
  const [isSaving] = form.change;

  return (
    <Dialog open={open} onOpenChange={isSaving ? undefined : form.onClose}>
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <NumbersForm {...form} />
      </DialogContent>
    </Dialog>
  );
}

function NumbersForm({ leagueId, mode, change: [isSaving, send], onClose }: NumbersFormProps) {
  const t = useTranslations();
  const [chosen, setChosen] = useState(mode);

  function save() {
    if (chosen === mode) return onClose();
    send((owner) => updateLeague(owner, { leagueId, statEntryMode: chosen }), {
      worked: () => {
        onClose();
        toast.add({ title: t("common.success.saved"), type: "success" });
      },
      input: () => toast.add({ title: t("common.outcomes.failed"), type: "error" }),
    });
  }

  return (
    <>
      <ChoiceCardRadioGroup
        legend={t("leagues.numbers.choice")}
        options={MODES.map((value) => ({ value, title: t(`leagues.numbers.who.${value}`) }))}
        value={chosen}
        onChange={setChosen}
        disabled={isSaving}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
          {t("common.actions.cancel")}
        </Button>
        <Button onClick={save} disabled={isSaving} focusableWhenDisabled>
          {isSaving ? t("common.pending.saving") : t("common.actions.save")}
        </Button>
      </DialogFooter>
    </>
  );
}

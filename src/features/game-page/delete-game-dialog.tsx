"use client";

import { deleteGame } from "@/features/game-page/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

interface DeleteGameDialogProps {
  gameId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteGameDialog({
  gameId,
  open,
  onOpenChange,
}: DeleteGameDialogProps) {
  const t = useTranslations();
  const router = useRouter();
  const [isDeleting, send] = useChange();

  const handleDelete = () => {
    send((owner) => deleteGame(owner, gameId), {
      worked: () => router.push("/games"),
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={isDeleting ? undefined : onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("game.actions.delete")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("game.deleteConfirmation.description")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>
            {t("common.actions.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={isDeleting}
            focusableWhenDisabled
          >
            {isDeleting
              ? t("common.pending.deleting")
              : t("common.actions.delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

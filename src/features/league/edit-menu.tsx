import { RowMenu } from "@/components/playground/row-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

interface EditMenuProps {
  id: string;
  name: string;
  isSaving: boolean;
  canRename?: boolean;
  canRemove?: boolean;
  onRename: () => void;
  onRemove: () => void;
  children?: ReactNode;
}

export function EditMenu({
  id,
  name,
  isSaving,
  canRename,
  canRemove,
  onRename,
  onRemove,
  children,
}: EditMenuProps) {
  const t = useTranslations();
  if (!canRename && !canRemove) return null;

  return (
    <RowMenu id={id} name={name} disabled={isSaving}>
      {canRename ? (
        <DropdownMenuItem onClick={onRename}>{t("membership.changeName")}</DropdownMenuItem>
      ) : null}
      {children}
      {canRemove ? (
        <DropdownMenuItem variant="destructive" onClick={onRemove}>
          {t("common.actions.remove")}
        </DropdownMenuItem>
      ) : null}
    </RowMenu>
  );
}

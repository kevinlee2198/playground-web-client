import { NameForm, type NameFormProps } from "@/components/playground/name-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TypographyMuted } from "@/components/ui/typography";

interface NameDialogProps extends NameFormProps {
  open: boolean;
  title: string;
  description?: string;
  finalFocus?: () => HTMLElement | null;
}

export function NameDialog({ open, title, description, finalFocus, ...form }: NameDialogProps) {
  const [isSaving] = form.change;

  return (
    <Dialog open={open} onOpenChange={isSaving ? undefined : form.onClose} disablePointerDismissal>
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {description ? <TypographyMuted>{description}</TypographyMuted> : null}
        <NameForm {...form} />
      </DialogContent>
    </Dialog>
  );
}

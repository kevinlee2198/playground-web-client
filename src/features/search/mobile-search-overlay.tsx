"use client";

import { Dialog, DialogClose, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { useSearchBox } from "@/features/search/use-search-box";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { SearchField } from "./search-field";
import { SearchList } from "./search-list";

function PhoneSearch({ onLeave }: { onLeave: () => void }) {
  const tCommon = useTranslations("common");
  const boxRef = useRef<HTMLInputElement>(null);
  const box = useSearchBox(boxRef, onLeave);

  return (
    <Autocomplete.Root {...box.rootProps} items={box.optionHrefs} inline open>
      <div className="flex items-center gap-3 border-b px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))]">
        <form {...box.formProps} className="flex-1">
          <SearchField ref={boxRef} type="search" className="h-11 md:text-base" />
        </form>
        <DialogClose className="min-h-11 min-w-11 shrink-0 rounded text-sm font-medium text-primary transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          {tCommon("actions.cancel")}
        </DialogClose>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom,0px)]">
        <SearchList box={box} />
      </div>
    </Autocomplete.Root>
  );
}

interface MobileSearchOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileSearchOverlay({ open, onOpenChange }: MobileSearchOverlayProps) {
  const t = useTranslations("search");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogPrimitive.Popup className="fixed inset-0 z-50 flex flex-col bg-background outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0">
          <DialogTitle className="sr-only">{t("title")}</DialogTitle>
          <PhoneSearch onLeave={() => onOpenChange(false)} />
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}

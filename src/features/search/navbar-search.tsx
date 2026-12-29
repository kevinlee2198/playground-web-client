"use client";

import { useSearchBox } from "@/features/search/use-search-box";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { useRef, useState, type FocusEvent } from "react";
import { SearchField } from "./search-field";
import { SearchList } from "./search-list";

export function NavbarSearch() {
  const formRef = useRef<HTMLFormElement>(null);
  const boxRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const box = useSearchBox(boxRef, () => setIsOpen(false));
  const isListShown = isOpen && (box.searchedText !== "" || box.recentToShow.length > 0);

  function handleBlur({ currentTarget, relatedTarget }: FocusEvent<HTMLFormElement>) {
    if (!isListShown || (relatedTarget && !currentTarget.contains(relatedTarget))) {
      setIsOpen(false);
    }
  }

  return (
    <Autocomplete.Root
      {...box.rootProps}
      items={isListShown ? box.optionHrefs : []}
      open={isListShown}
      onOpenChange={setIsOpen}
      openOnInputClick
    >
      <form ref={formRef} {...box.formProps} onBlur={handleBlur}>
        <SearchField
          ref={boxRef}
          className="w-48 transition-[width] duration-[var(--duration-normal)] ease-[var(--ease-default)] focus:w-64 lg:w-64 lg:focus:w-96"
        />
        <Autocomplete.Portal container={formRef}>
          <Autocomplete.Positioner align="start" sideOffset={4} className="isolate z-50">
            <Autocomplete.Popup
              finalFocus={true}
              className="relative w-80 origin-(--transform-origin) rounded-md bg-popover text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
            >
              <SearchList box={box} />
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </form>
    </Autocomplete.Root>
  );
}

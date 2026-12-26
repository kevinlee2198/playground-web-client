"use client";

import type { StatCategoryKey } from "@/lib/stats/categories";
import {
  type ChangeEvent,
  type FocusEvent,
  type HTMLAttributes,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ActiveCellStore } from "./active-cell";
import { allowedText, textOfValue, valueOfText } from "./entered-text";
import type { NumberKind } from "./entering";
import { useStatEntry } from "./use-stat-entry";

const INPUT_MODE = {
  count: "numeric",
  signedYards: "text",
  innings: "decimal",
} as const satisfies Record<NumberKind, HTMLAttributes<HTMLInputElement>["inputMode"]>;

interface CellEditorProps {
  activeCell: ActiveCellStore;
  category: StatCategoryKey;
  rowKey: string;
  targetId: string;
  kind: NumberKind;
  firstText: string | null;
  label: string;
  problemId: string | null;
}

export function CellEditor({
  activeCell,
  category,
  rowKey,
  targetId,
  kind,
  firstText,
  label,
  problemId,
}: CellEditorProps) {
  const statEntry = useStatEntry();
  const field = useRef<HTMLInputElement>(null);
  const [firstValue] = useState(() => {
    const shown = statEntry.shown(category, rowKey, targetId);
    return typeof shown === "number" ? shown : null;
  });

  useLayoutEffect(() => {
    const input = field.current!;
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length, input.value.length);
    input.closest("td")!.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);

  function keepAllowed({ currentTarget: input }: ChangeEvent<HTMLInputElement>) {
    const text = allowedText(input.value, kind);
    if (text === input.value) return;
    const cursor = allowedText(input.value.slice(0, input.selectionStart!), kind).length;
    input.value = text;
    input.setSelectionRange(cursor, cursor);
  }

  function leave({ currentTarget: input }: FocusEvent<HTMLInputElement>) {
    const cell = { rowKey, targetId };
    if (document.activeElement === input || !activeCell.editing(cell)) return;
    const value = valueOfText(input.value);
    if (value !== undefined && value !== firstValue) {
      statEntry.enter(category, rowKey, targetId, value);
    }
    activeCell.stopEditing(cell);
  }

  return (
    <input
      ref={field}
      type="text"
      inputMode={INPUT_MODE[kind]}
      enterKeyHint="next"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      aria-label={label}
      aria-invalid={problemId !== null || undefined}
      aria-describedby={problemId ?? undefined}
      defaultValue={firstText ?? textOfValue(firstValue)}
      onChange={keepAllowed}
      onBlur={leave}
      className="absolute inset-0 size-full bg-card px-1.5 text-inherit outline-2 -outline-offset-2 outline-ring [text-align:inherit]"
    />
  );
}

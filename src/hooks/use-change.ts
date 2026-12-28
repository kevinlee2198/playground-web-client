import { usePageSubject } from "@/components/auth/page-person";
import { announceWhile } from "@/components/playground/send-status";
import { toast } from "@/components/ui/toast";
import { focusedControl } from "@/lib/focused-control";
import type { ChangeError, Outcome, Owner } from "@/lib/graphql/change";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

type ErrorWithoutInput = ChangeError & { __typename: "RefusedError" | "RateLimitedError" };

type Send = {
  <TData, TError extends ErrorWithoutInput>(
    action: (owner: Owner) => Promise<Outcome<TData, TError>>,
    handlers?: { worked?: (data: TData) => void; input?: never; readAgain?: () => void },
  ): void;
  <TData, TError extends ChangeError>(
    action: (owner: Owner) => Promise<Outcome<TData, TError>>,
    handlers: {
      worked?: (data: TData) => void;
      input: "InputError" extends TError["__typename"] ? () => void : never;
      readAgain?: () => void;
    },
  ): void;
};

type Sentence = "refused" | "signIn" | "failed" | "tooMany";

export async function outcomeOf<TData, TError>(
  send: () => Promise<Outcome<TData, TError>>,
): Promise<Outcome<TData, TError>> {
  try {
    return await send();
  } catch (error) {
    unstable_rethrow(error);
    return { kind: "failed" };
  }
}

export function sentenceOf(outcome: Outcome<unknown, ChangeError>): Sentence | null {
  switch (outcome.kind) {
    case "worked":
    case "differentPerson":
      return null;
    case "signIn":
    case "failed":
      return outcome.kind;
  }

  switch (outcome.error.__typename) {
    case "RefusedError":
      return "refused";
    case "RateLimitedError":
      return "tooMany";
    case "InputError":
      return null;
  }
  return "failed";
}

export function useChange(): [isSaving: boolean, send: Send] {
  const t = useTranslations("common.outcomes");
  const owner = usePageSubject();
  const [isSaving, startTransition] = useTransition();
  const sentFrom = useRef<Element | null>(null);

  useEffect(() => {
    // The browser takes the focus from a control that is disabled while the change is sent.
    if (isSaving || document.activeElement !== document.body) return;
    if (sentFrom.current instanceof HTMLElement) sentFrom.current.focus({ preventScroll: true });
  }, [isSaving]);

  function say(sentence: Sentence) {
    toast.add({ title: t(sentence), type: "error" });
  }

  function send<TData>(
    action: (owner: Owner) => Promise<Outcome<TData, ChangeError>>,
    {
      worked,
      input,
      readAgain,
    }: { worked?: (data: TData) => void; input?: () => void; readAgain?: () => void } = {},
  ) {
    if (isSaving) return;
    sentFrom.current = focusedControl();

    function startReading() {
      readAgain?.();
    }

    startTransition(async () => {
      const outcome = await announceWhile(() => outcomeOf(() => action(owner)));
      if (outcome.kind === "worked") {
        sentFrom.current = null;
        const { data } = outcome;
        return startTransition(() => worked?.(data));
      }

      const sentence = sentenceOf(outcome);
      if (sentence) say(sentence);
      if (outcome.kind !== "refused") return;

      switch (outcome.error.__typename) {
        case "RefusedError":
          return startTransition(startReading);
        case "InputError":
          if (input) return startTransition(input);
          say("failed");
      }
    });
  }

  return [isSaving, send];
}

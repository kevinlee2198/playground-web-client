import { usePageSubject } from "@/components/auth/page-person";
import { toast } from "@/components/ui/toast";
import type { ChangeError, Outcome, Owner } from "@/lib/graphql/change";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";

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
    startTransition(async () => {
      const outcome = await outcomeOf(() => action(owner));
      if (outcome.kind === "worked") {
        const { data } = outcome;
        return startTransition(() => worked?.(data));
      }

      const sentence = sentenceOf(outcome);
      if (sentence) say(sentence);
      if (outcome.kind !== "refused") return;

      switch (outcome.error.__typename) {
        case "RefusedError":
          if (readAgain) {
            startTransition(() => {
              // eslint-disable-next-line no-restricted-syntax -- the promise of the read is dropped, so the transition does not wait for it
              readAgain();
            });
          }
          return;
        case "InputError":
          if (input) return startTransition(input);
          say("failed");
      }
    });
  }

  return [isSaving, send];
}

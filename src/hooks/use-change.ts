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

export function useChange(): [isSaving: boolean, send: Send] {
  const t = useTranslations("common.outcomes");
  const owner = usePageSubject();
  const [isSaving, startTransition] = useTransition();

  function say(sentence: "refused" | "signIn" | "failed" | "tooMany") {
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
      let outcome: Outcome<TData, ChangeError>;
      try {
        outcome = await action(owner);
      } catch (error) {
        unstable_rethrow(error);
        outcome = { kind: "failed" };
      }

      switch (outcome.kind) {
        case "worked": {
          const { data } = outcome;
          return startTransition(() => worked?.(data));
        }
        case "signIn":
          return say("signIn");
        case "differentPerson":
          return;
        case "failed":
          return say("failed");
      }

      switch (outcome.error.__typename) {
        case "RefusedError":
          say("refused");
          if (readAgain) startTransition(readAgain);
          return;
        case "RateLimitedError":
          return say("tooMany");
        case "InputError":
          if (input) return startTransition(input);
      }
      say("failed");
    });
  }

  return [isSaving, send];
}

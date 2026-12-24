import { forgetRecentSearches } from "@/hooks/use-recent-searches";
import { signOut } from "./auth-client";
import { askWhoIsHere, expectLogout, noteSignOut, recheck, setLeaving } from "./who-is-here";

interface SignOutAnswer {
  url: string;
  subject: string | null;
}

const SIGN_OUT_LIMIT_MS = 10_000;

async function goToKeycloak(shown: string | null): Promise<boolean> {
  try {
    const { error } = await signOut({
      fetchOptions: {
        keepalive: true,
        signal: AbortSignal.timeout(SIGN_OUT_LIMIT_MS),
        onSuccess: ({ data }: { data: SignOutAnswer }) => {
          noteSignOut([data.subject, shown]);
          forgetRecentSearches();
          expectLogout(data.url);
        },
      },
    });
    return !error;
  } catch {
    return false;
  }
}

export async function signOutEverywhere(shown: string | null): Promise<boolean> {
  setLeaving(true);
  noteSignOut([shown]);
  if (await goToKeycloak(shown)) return true;

  const isNobodyHere = (await askWhoIsHere()) === null;
  if (isNobodyHere && (await goToKeycloak(shown))) return true;

  setLeaving(false);
  recheck();
  return false;
}

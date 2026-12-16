import { genericOAuthClient } from "better-auth/client/plugins";
import { nextCookies } from "better-auth/next-js";
import { createAuthClient } from "better-auth/react";
import { useSyncExternalStore } from "react";

const authClient = createAuthClient({
  plugins: [
    genericOAuthClient(),
    nextCookies(),
  ],
});

export const { signIn, signUp, signOut } = authClient;

const subscribeToNothing = () => () => {};

export function useSession(): ReturnType<typeof authClient.useSession> {
  const session = authClient.useSession();
  const isHydrating = useSyncExternalStore(
    subscribeToNothing,
    () => false,
    () => true,
  );

  return isHydrating ? { ...session, data: null, error: null, isPending: true } : session;
}

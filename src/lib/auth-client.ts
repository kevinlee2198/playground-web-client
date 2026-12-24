import { createAuthClient } from "better-auth/react";

const client = createAuthClient();

type SessionState = ReturnType<typeof client.useSession>;
type SignedInSession = NonNullable<SessionState["data"]> & { subject: string | null };

export const useSession = client.useSession as () => Omit<SessionState, "data"> & {
  data: SignedInSession | null;
};

export const getSession = client.getSession as (options?: {
  fetchOptions?: { signal?: AbortSignal };
}) => Promise<{ data: SignedInSession | null; error: object | null }>;

export const { $store, signOut } = client;

export function signInWithKeycloak() {
  return client.signIn.social({ provider: "keycloak", callbackURL: window.location.href });
}

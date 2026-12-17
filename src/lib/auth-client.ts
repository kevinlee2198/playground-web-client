import { createAuthClient } from "better-auth/react";

export const { signIn, signUp, signOut, useSession } = createAuthClient();

export function signInWithKeycloak() {
  return signIn.social({ provider: "keycloak", callbackURL: window.location.href });
}

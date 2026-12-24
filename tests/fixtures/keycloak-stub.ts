import { createHash, randomUUID } from "node:crypto";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { SignJWT, exportJWK, generateKeyPair } from "jose";

export const KEYCLOAK_STUB_PORT = 3901;
export const KEYCLOAK_STUB_REALM = "test";
export const KEYCLOAK_STUB_CLIENT_ID = "test-client";

export const KEYCLOAK_STUB_PROFILE = {
  sub: "keycloak-test-user",
  email: "testuser@example.com",
  name: "Test User",
};

export async function startKeycloakStub(port = 0) {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "stub", alg: "RS256", use: "sig" };
  const realmPath = `/realms/${KEYCLOAK_STUB_REALM}`;
  let issuer = "";
  const codes = new Map<string, { challenge: string; redirectUri: string; nonce: string; person: string | null }>();
  const refreshTokens = new Set<string>();

  const stub = {
    url: "",
    available: true,
    refuseRefresh: false,
    singleUseRefresh: false,
    keepsRefreshToken: false,
    failRefresh: null as ((res: ServerResponse) => void) | null,
    tokenDelay: 0,
    tokenPadding: 0,
    profile: { ...KEYCLOAK_STUB_PROFILE },
    issued: 0,
    refreshes: 0,
    lastIdToken: "",
    lastTokenRequest: new URLSearchParams(),
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };

  async function issueTokens(nonce: string | undefined, person: string | null = null) {
    const issue = ++stub.issued;
    const { sub, ...claims } = person
      ? { sub: person, name: person, email: `${person}@example.com` }
      : stub.profile;
    stub.lastIdToken = await new SignJWT({
      ...claims,
      email_verified: true,
      preferred_username: "testuser",
      ...(nonce ? { nonce } : {}),
    })
      .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
      .setIssuer(issuer)
      .setSubject(sub)
      .setAudience(KEYCLOAK_STUB_CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
    const refreshToken = `stub-refresh-${issue}`;
    refreshTokens.add(refreshToken);
    return {
      access_token: `stub-access-${issue}${stub.tokenPadding ? `.${"x".repeat(stub.tokenPadding)}` : ""}`,
      refresh_token: refreshToken,
      id_token: stub.lastIdToken,
      token_type: "Bearer",
      expires_in: 300,
      refresh_expires_in: 1800,
      scope: "openid profile email",
    };
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", stub.url);
    let body = "";
    for await (const chunk of req) body += chunk;
    const json = (status: number, data: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(data));
    };
    const redirect = (location: string) => {
      res.writeHead(302, { location });
      res.end();
    };

    if (!stub.available) return json(503, { error: "unavailable" });

    switch (url.pathname) {
      case `${realmPath}/.well-known/openid-configuration`:
        return json(200, {
          issuer,
          authorization_endpoint: `${issuer}/protocol/openid-connect/auth`,
          token_endpoint: `${issuer}/protocol/openid-connect/token`,
          userinfo_endpoint: `${issuer}/protocol/openid-connect/userinfo`,
          end_session_endpoint: `${issuer}/protocol/openid-connect/logout`,
          jwks_uri: `${issuer}/protocol/openid-connect/certs`,
          id_token_signing_alg_values_supported: ["RS256"],
        });
      case `${realmPath}/protocol/openid-connect/certs`:
        return json(200, { keys: [jwk] });
      case `${realmPath}/protocol/openid-connect/auth`: {
        const query = url.searchParams;
        if (query.get("client_id") !== KEYCLOAK_STUB_CLIENT_ID) return json(400, { error: "invalid_client" });
        if (query.get("code_challenge_method") !== "S256") return json(400, { error: "invalid_request" });
        const code = randomUUID();
        codes.set(code, {
          challenge: query.get("code_challenge") ?? "",
          redirectUri: query.get("redirect_uri") ?? "",
          nonce: query.get("nonce") ?? "",
          person: query.get("person"),
        });
        const callback = new URL(query.get("redirect_uri") ?? "");
        callback.searchParams.set("code", code);
        callback.searchParams.set("state", query.get("state") ?? "");
        return redirect(callback.href);
      }
      case `${realmPath}/protocol/openid-connect/token`: {
        const params = new URLSearchParams(body);
        stub.lastTokenRequest = params;
        if (stub.tokenDelay) await new Promise((resolve) => setTimeout(resolve, stub.tokenDelay));
        if (params.get("client_id") !== KEYCLOAK_STUB_CLIENT_ID) return json(401, { error: "invalid_client" });
        if (params.get("grant_type") === "refresh_token") {
          stub.refreshes += 1;
          if (stub.failRefresh) return stub.failRefresh(res);
          if (stub.refuseRefresh || !refreshTokens.has(params.get("refresh_token") ?? "")) {
            return json(400, { error: "invalid_grant" });
          }
          if (stub.singleUseRefresh) refreshTokens.delete(params.get("refresh_token") ?? "");
          const tokens = await issueTokens(undefined);
          return json(200, stub.keepsRefreshToken ? { ...tokens, refresh_token: undefined } : tokens);
        }
        const grant = codes.get(params.get("code") ?? "");
        codes.delete(params.get("code") ?? "");
        const challenge = createHash("sha256").update(params.get("code_verifier") ?? "").digest("base64url");
        if (!grant || grant.challenge !== challenge || grant.redirectUri !== params.get("redirect_uri")) {
          return json(400, { error: "invalid_grant" });
        }
        return json(200, await issueTokens(grant.nonce || undefined, grant.person));
      }
      case `${realmPath}/protocol/openid-connect/logout`:
        if (url.searchParams.has("stay")) {
          res.writeHead(204);
          return res.end();
        }
        return redirect(url.searchParams.get("post_logout_redirect_uri") ?? "/");
      default:
        return json(404, { error: "not_found" });
    }
  });

  await new Promise<void>((resolve) => server.listen(port, resolve));
  stub.url = `http://localhost:${(server.address() as AddressInfo).port}`;
  issuer = `${stub.url}${realmPath}`;
  return stub;
}

export type KeycloakStub = Awaited<ReturnType<typeof startKeycloakStub>>;

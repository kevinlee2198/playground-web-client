interface Account {
  realm: string;
  clientId: string;
  username: string;
  password: string;
}

export async function askForToken({ realm, clientId, username, password }: Account) {
  const response = await fetch(
    `${process.env.KEYCLOAK_URL}/realms/${realm}/protocol/openid-connect/token`,
    {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "password",
        client_id: clientId,
        username,
        password,
      }),
    },
  );
  if (!response.ok) throw new Error(`Keycloak gave ${clientId} no token: HTTP ${response.status}`);
  const { access_token: token }: { access_token: string } = await response.json();
  return token;
}

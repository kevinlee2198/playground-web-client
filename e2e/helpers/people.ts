import { randomBytes } from "node:crypto";

const { KEYCLOAK_URL, KEYCLOAK_REALM, KEYCLOAK_ADMIN_USERNAME, KEYCLOAK_ADMIN_PASSWORD } =
  process.env;

export interface Person {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
}

async function adminToken(): Promise<string> {
  const response = await fetch(`${KEYCLOAK_URL}/realms/master/protocol/openid-connect/token`, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "password",
      client_id: "admin-cli",
      username: KEYCLOAK_ADMIN_USERNAME!,
      password: KEYCLOAK_ADMIN_PASSWORD!,
    }),
  });
  if (!response.ok) throw new Error(`Keycloak gave no admin token: HTTP ${response.status}`);
  return (await response.json()).access_token;
}

export async function makePerson(firstName = "Ann"): Promise<Person> {
  const username = `${firstName.toLowerCase()}_${randomBytes(6).toString("hex")}`;
  const person = {
    username,
    password: randomBytes(12).toString("hex"),
    firstName,
    lastName: "Journey",
  };
  const response = await fetch(`${KEYCLOAK_URL}/admin/realms/${KEYCLOAK_REALM}/users`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await adminToken()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      username,
      email: `${username}@example.com`,
      emailVerified: true,
      firstName: person.firstName,
      lastName: person.lastName,
      enabled: true,
      credentials: [{ type: "password", value: person.password, temporary: false }],
    }),
  });
  if (!response.ok) throw new Error(`Keycloak made no person: HTTP ${response.status}`);
  return person;
}

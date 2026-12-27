import { randomBytes } from "node:crypto";
import { as } from "./data";
import { askForToken } from "./token";

const { KEYCLOAK_URL, KEYCLOAK_REALM, KEYCLOAK_ADMIN_USERNAME, KEYCLOAK_ADMIN_PASSWORD } =
  process.env;

export interface Person {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
}

export async function makePerson(firstName = "Ann", { hasAccount = true } = {}): Promise<Person> {
  const username = `${firstName.toLowerCase()}_${randomBytes(6).toString("hex")}`;
  const password = randomBytes(12).toString("hex");
  const lastName = "Journey";
  const adminToken = await askForToken({
    realm: "master",
    clientId: "admin-cli",
    username: KEYCLOAK_ADMIN_USERNAME!,
    password: KEYCLOAK_ADMIN_PASSWORD!,
  });
  const response = await fetch(`${KEYCLOAK_URL}/admin/realms/${KEYCLOAK_REALM}/users`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      username,
      email: `${username}@example.com`,
      emailVerified: true,
      firstName,
      lastName,
      enabled: true,
      credentials: [{ type: "password", value: password, temporary: false }],
    }),
  });
  if (!response.ok) throw new Error(`Keycloak made no person: HTTP ${response.status}`);

  const person = { username, password, firstName, lastName };
  if (hasAccount) await as(person).openAccount();
  return person;
}

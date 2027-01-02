import { beforeEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../helpers/render-with-messages";
import { SIGNED_IN } from "../helpers/token-results";

const { authExchange, formProps } = vi.hoisted(() => ({
  authExchange: vi.fn(),
  formProps: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authExchange }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken: async () => SIGNED_IN }));
vi.mock("@/components/auth/load-account-state", () => import("../helpers/active-account"));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: null, isPending: true }),
}));
vi.mock("next-intl/server", () => import("../helpers/server-translations"));
vi.mock("@/features/group/weekly-game/change-weekly-game", () => ({
  ChangeWeeklyGame: (props: object) => {
    formProps(props);
    return null;
  },
}));

import WeeklyGamePage from "@/app/[locale]/group/[id]/weekly-game/[seriesId]/page";
import { mockOpenedWeeklyGame } from "../../tests/fixtures/mock-data/weekly-games";

beforeEach(() => vi.clearAllMocks());

it("opens a weekly game on the day it is at its place, also when the group is a day behind", async () => {
  const timeZone = "Pacific/Kiritimati";
  const group = { id: "group-1", name: "Tuesday Hoops", timezone: "Pacific/Pago_Pago" };
  const series = { ...mockOpenedWeeklyGame(), timeZone, canUpdate: true };
  authExchange.mockResolvedValue({ kind: "answer", data: { group: { ...group, series } }, errors: [] });

  const params = Promise.resolve({ id: "group-1", seriesId: "series-1" });
  renderWithMessages(<>{await WeeklyGamePage({ params })}</>);

  expect(formProps.mock.lastCall![0].today).toBe(Temporal.Now.plainDateISO(timeZone).toString());
});

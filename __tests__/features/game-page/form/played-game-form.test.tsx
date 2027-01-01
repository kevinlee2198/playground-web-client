import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { SportType } from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import { found, foundPeople } from "../../../helpers/found-users";
import { BOSTON_COMMON_LINE, bostonCommon } from "../../../helpers/location-search";
import { pickOption } from "../../../helpers/pick-option";
import { renderWithMessages } from "../../../helpers/render-with-messages";
import {
  mockGroupGamesOfDay,
  mockGroupPeople,
  mockScoredSides,
  sundayTennis,
  tuesdayHoops,
} from "../../../../tests/fixtures/mock-data/groups";
import { mockFoundUser } from "../../../../tests/fixtures/mock-data/search";
import { mockVenue } from "../../../../tests/fixtures/mock-data/venue";

const {
  logGame,
  push,
  readGroupGamesOfDay,
  readGroupPeople,
  readGroupsToAddTo,
  readGuests,
  readSearchUsers,
} = vi.hoisted(() => ({
  logGame: vi.fn(),
  push: vi.fn(),
  readGroupGamesOfDay: vi.fn(),
  readGroupPeople: vi.fn(),
  readGroupsToAddTo: vi.fn(),
  readGuests: vi.fn(),
  readSearchUsers: vi.fn(),
}));

vi.mock("@/features/game-page/actions", () => ({ logGame }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({ push }),
}));
vi.mock("@/features/game-page/reads/read-group-games-of-day", () => ({ readGroupGamesOfDay }));
vi.mock("@/features/search/reads/read-search-users", () => ({ readSearchUsers }));
vi.mock("@/features/game-page/reads/read-guests", () => ({ readGuests }));
vi.mock("@/features/game-page/reads/read-group-people", () => ({ readGroupPeople }));
vi.mock("@/features/game-page/reads/read-groups-to-add-to", () => ({ readGroupsToAddTo }));
vi.mock(
  "@/components/location/use-location-search",
  () => import("../../../helpers/location-search"),
);

import { PlayedGameForm } from "@/features/game-page/form/played-game-form";
import { toast } from "@/components/ui/toast";

const priya = mockFoundUser({
  id: "priya-id",
  username: "priya",
  firstName: "Priya",
  lastName: "Shah",
  displayName: "Priya Shah",
});
const PRIYA = /^Priya Shah/;
const memberPriya = {
  id: "member-1",
  name: "Priya Shah",
  user: { id: "priya-id", username: "priya" },
};

async function choose(placeholder: string, option: string) {
  fireEvent.keyDown(screen.getByPlaceholderText(placeholder), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

function renderForm(props: Partial<ComponentProps<typeof PlayedGameForm>> = {}) {
  return renderWithMessages(<PlayedGameForm viewerId="me" groups={[]} {...props} />);
}

async function open(
  sport: string,
  format?: string,
  props?: Partial<ComponentProps<typeof PlayedGameForm>>,
) {
  renderForm(props);
  await choose("Select a sport", sport);
  if (format) await choose("Select a format", format);
}

const side = (name: string) => within(screen.getByRole("group", { name }));

function search(on: string, text: string) {
  fireEvent.change(side(on).getByLabelText("Add Players"), { target: { value: text } });
}

async function addTyped(on: string, name: string) {
  search(on, name);
  fireEvent.click(await side(on).findByRole("button", { name: `Add “${name}”` }));
}

async function addPriya(on: string) {
  search(on, "Pri");
  fireEvent.click(await side(on).findByRole("button", { name: PRIYA }));
}

function remove(name: string) {
  fireEvent.click(screen.getByRole("button", { name: `Remove ${name}` }));
}

function score(label: string, value: string) {
  fireEvent.change(screen.getByRole("spinbutton", { name: label }), { target: { value } });
}

function enter(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function pickBostonCommon() {
  enter("Where?", "Boston");
  fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
}

const earlierNames = (...names: string[]) => ({
  kind: "loaded",
  data: {
    edges: names.map((displayName, index) => ({ node: { id: `${index + 1}`, displayName } })),
    pageInfo: { hasNextPage: false, endCursor: null },
  },
});

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
}

async function savedInput() {
  save();
  await waitFor(() => expect(logGame).toHaveBeenCalledOnce());
  const [owner, input] = logGame.mock.calls[0];
  expect(owner).toBe("alice");
  return input;
}

async function expectComplaints(...sentences: string[]) {
  save();
  await waitFor(() =>
    expect(screen.queryAllByRole("alert").map(({ textContent }) => textContent)).toEqual(sentences),
  );
  expect(logGame).not.toHaveBeenCalled();
}

beforeAll(async function drawTheFormOnceBecauseTheFirstTimeIsSlow() {
  const { unmount } = renderForm();
  await choose("Select a sport", "Basketball");
  unmount();
});

beforeEach(() => {
  logGame.mockReset().mockResolvedValue({
    kind: "worked",
    data: { __typename: "LogGameResponse", game: { id: "7", shareToken: "a token" } },
  });
  readSearchUsers.mockReset().mockResolvedValue(foundPeople(priya));
  readGuests.mockReset().mockResolvedValue(earlierNames());
  readGroupGamesOfDay
    .mockReset()
    .mockResolvedValue({ kind: "loaded", data: mockGroupGamesOfDay([]) });
  readGroupPeople.mockReset().mockResolvedValue({
    kind: "loaded",
    data: mockGroupPeople([
      { id: "member-0", name: "Dev", user: { id: "me", username: "dev" } },
      memberPriya,
      { id: "member-2", name: "Kim" },
      { id: "member-5", name: null },
      { id: "member-3", name: "Jamie" },
    ]),
  });
  push.mockReset();
  vi.mocked(toast.add).mockReset();
});

describe("the game that is sent", () => {
  it("has both teams with accounts and typed names, and the score under those names", async () => {
    renderForm({ sportType: SportType.BASKETBALL, format: SportFormat.FIVE_ON_FIVE });
    await addPriya("Team 1");
    await addTyped("Team 2", "Jamie");
    score("You & Priya Shah", "21");
    score("Jamie", "0");

    expect((await savedInput()).sides).toEqual([
      {
        name: undefined,
        athletes: [{ userId: "me" }, { userId: "priya-id" }],
        score: { points: 21 },
      },
      { name: undefined, athletes: [{ newGuestName: "Jamie" }], score: { points: 0 } },
    ]);
  });

  it("has the chosen sport and format, the team's name and today without a time, and is opened once it is saved", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T03:00:00Z") });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await open("Basketball", "5v5");
    fireEvent.change(side("Team 1").getByLabelText("Team Name"), { target: { value: " Reds " } });
    score("Reds", "21");
    score("Team 2", "0");

    expect(await savedInput()).toEqual({
      requestId: expect.any(String),
      sport: { basketball: { format: "FIVE_ON_FIVE" } },
      start: { date: "2026-12-30", timeZone: "America/New_York" },
      sides: [
        { name: "Reds", athletes: [{ userId: "me" }], score: { points: 21 } },
        { name: "Team 2", athletes: [], score: { points: 0 } },
      ],
      visibility: "LINK",
    });
    await waitFor(() => expect(push).toHaveBeenCalledWith("/game/7?token=a%20token"));
  });

  it("calls a team with no name and nobody on it Team 2, and has no score when none was entered", async () => {
    await open("Baseball");

    expect((await savedInput()).sides).toEqual([
      { name: undefined, athletes: [{ userId: "me" }], score: undefined },
      { name: "Team 2", athletes: [], score: undefined },
    ]);
  });

  it("has no team names in singles, and the tiebreak of a set", async () => {
    await open("Tennis", "Doubles");
    fireEvent.change(side("Team 1").getByLabelText("Team Name"), { target: { value: "Aces" } });
    await choose("Select a format", "Singles");
    expect(screen.queryByLabelText("Team Name")).not.toBeInTheDocument();
    await addTyped("Side 2", "Kim");
    score("You, Set 1", "7");
    score("Kim, Set 1", "6");
    score("Kim, tiebreak points, Set 1", "4");

    const { sport, sides } = await savedInput();
    expect(sport).toEqual({ tennis: { format: "SINGLES" } });
    expect(sides).toEqual([
      {
        name: undefined,
        athletes: [{ userId: "me" }],
        score: { tennisSets: [{ games: 7, tiebreakPoints: null }] },
      },
      {
        name: undefined,
        athletes: [{ newGuestName: "Kim" }],
        score: { tennisSets: [{ games: 6, tiebreakPoints: 4 }] },
      },
    ]);
  });

  it("has one or two people on each side in doubles", async () => {
    await open("Pickleball", "Doubles");
    await addPriya("Team 1");
    expect(side("Team 1").queryByLabelText("Add Players")).not.toBeInTheDocument();
    expect(side("Team 1").getByRole("button", { name: "Remove Priya Shah" })).toHaveFocus();
    await addTyped("Team 2", "Kim");

    const { sides } = await savedInput();
    expect(sides.map(({ athletes }: { athletes: unknown[] }) => athletes)).toEqual([
      [{ userId: "me" }, { userId: "priya-id" }],
      [{ newGuestName: "Kim" }],
    ]);
  });

  it("can be seen by anyone with the link or only by the people in it", async () => {
    await open("Baseball");
    const audience = within(screen.getByRole("radiogroup", { name: "Who can see this" }));
    const names = ["Anyone with the link", "Only the people in this game"];
    expect(audience.getAllByRole("radio")).toEqual(
      names.map((name) => audience.getByRole("radio", { name })),
    );
    expect(audience.getByRole("radio", { name: names[0] })).toBeChecked();
    fireEvent.click(audience.getByRole("radio", { name: names[1] }));

    expect((await savedInput()).visibility).toBe("PRIVATE");
  });

  it("begins with the sport, the format and the day it was opened with", async () => {
    renderForm({
      sportType: SportType.BASKETBALL,
      format: SportFormat.THREE_ON_THREE,
      day: "2026-11-22",
    });
    score("You", "21");
    score("Team 2", "15");

    const { sport, start, sides } = await savedInput();
    expect(sport).toEqual({ basketball: { format: "THREE_ON_THREE" } });
    expect(start.date).toBe("2026-11-22");
    expect(sides[1].score).toEqual({ points: 15 });
  });
});

describe("the time", () => {
  it("is sent on the chosen day", async () => {
    renderForm({ day: "2026-11-22" });
    await choose("Select a sport", "Baseball");
    enter("Start Time", "19:30");

    expect((await savedInput()).start).toEqual({
      date: "2026-11-22",
      at: "2026-11-22T19:30",
      timeZone: "America/New_York",
    });
  });

  it("is not sent once it was taken away with one press", async () => {
    await open("Baseball");
    expect(screen.queryByRole("button", { name: "Remove the time" })).not.toBeInTheDocument();
    enter("Start Time", "19:30");
    fireEvent.click(screen.getByRole("button", { name: "Remove the time" }));

    expect(screen.getByLabelText("Start Time")).toHaveValue("");
    expect(screen.getByLabelText("Start Time")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Remove the time" })).not.toBeInTheDocument();
    expect((await savedInput()).start.at).toBeUndefined();
  });

  it("stops the save while only a part of it was entered", async () => {
    await open("Baseball");
    const time = screen.getByLabelText<HTMLInputElement>("Start Time");
    const unfinished = vi.spyOn(time.validity, "badInput", "get").mockReturnValue(true);
    fireEvent.blur(time);
    await expectComplaints("Finish the time or remove it.");
    expect(time).toHaveFocus();

    unfinished.mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Remove the time" }));
    expect((await savedInput()).start.at).toBeUndefined();
  });
});

describe("the place", () => {
  it("is sent with its court, and no hint calls its address public", async () => {
    await open("Baseball");
    pickBostonCommon();
    enter("Court or field", "Court 3");
    expect(screen.getByLabelText("Where?")).not.toHaveAccessibleDescription();

    expect(await savedInput()).toMatchObject({ place: { own: bostonCommon }, court: "Court 3" });
  });

  it("takes its court along when it is taken away", async () => {
    await open("Baseball");
    pickBostonCommon();
    enter("Court or field", "Court 3");
    fireEvent.click(screen.getByRole("button", { name: "Clear location" }));

    const { place, court } = await savedInput();
    expect([place, court]).toEqual([undefined, undefined]);
  });

  it("is the venue the form was opened for", async () => {
    renderForm({ venue: mockVenue() });
    await choose("Select a sport", "Baseball");

    expect((await savedInput()).place).toEqual({ venueId: "9" });
  });
});

describe("the note", () => {
  it("is sent without the spaces around it", async () => {
    await open("Baseball");
    enter("Note", " Rain in the third.\n");

    expect((await savedInput()).description).toBe("Rain in the third.");
  });

  it("is not sent when it is empty, and stops the save when it is too long", async () => {
    await open("Baseball");
    enter("Note", "x".repeat(1001));
    await expectComplaints("Must be 1,000 characters or less");
    expect(screen.getByLabelText("Note")).toHaveFocus();

    enter("Note", " ");
    expect((await savedInput()).description).toBeUndefined();
  });
});

describe("the people of a side", () => {
  it("cannot be chosen twice", async () => {
    await open("Basketball", "5v5");
    await addPriya("Team 1");
    expect(side("Team 1").getByLabelText("Add Players")).toHaveValue("");
    search("Team 2", "Pri");

    expect(await side("Team 2").findByText("Chosen")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: PRIYA })).not.toBeInTheDocument();
  });

  it("come from earlier games first, and are sent as the same person and not as a new name", async () => {
    readGuests.mockResolvedValue(earlierNames("Jamie", "Jamila"));
    await open("Basketball", "5v5");
    search("Team 2", " Jam ");
    const found = within(await side("Team 2").findByRole("list", { name: "Results" }));
    expect(found.getAllByRole("button").map(({ textContent }) => textContent)).toEqual([
      "Jamie",
      "Jamila",
      "Priya Shah@priya",
    ]);
    expect(readGuests).toHaveBeenCalledExactlyOnceWith(
      { search: "Jam", first: 5 },
      expect.any(AbortSignal),
    );
    fireEvent.click(found.getByRole("button", { name: "Jamie" }));
    expect(side("Team 2").getByLabelText("Add Players")).toHaveValue("");

    search("Team 1", "Jam");
    expect(await side("Team 1").findByText("Chosen")).toBeInTheDocument();
    search("Team 1", "");
    expect((await savedInput()).sides[1].athletes).toEqual([{ guestId: "1" }]);
  });

  it("are read out when they were added, also a second time", async () => {
    await open("Basketball", "5v5");
    const announced = () =>
      side("Team 2")
        .getAllByRole("status")
        .map(({ textContent }) => textContent)
        .join("");
    await addTyped("Team 2", "Jamie");
    expect(announced()).toBe("Jamie added");
    remove("Jamie");
    expect(announced()).toBe("");
    await addTyped("Team 2", "Jamie");
    expect(announced()).toBe("Jamie added");
  });

  it("are read out again when the next one has the same name", async () => {
    await open("Basketball", "5v5");
    await addTyped("Team 2", "Sam");
    expect(side("Team 2").getByText("Sam added")).toBeInTheDocument();
    search("Team 2", "Sam");
    expect(side("Team 2").queryByText("Sam added")).not.toBeInTheDocument();
    await addTyped("Team 2", "Sam");
    expect(side("Team 2").getByText("Sam added")).toBeInTheDocument();
  });

  it("offer Add me on each team with room while the person is on none",async () => {
    await open("Tennis", "Singles");
    await addTyped("Side 2", "Kim");
    expect(screen.queryByRole("button", { name: "Add me" })).not.toBeInTheDocument();

    remove("You");
    expect(side("Side 2").queryByRole("button", { name: "Add me" })).not.toBeInTheDocument();
    remove("Kim");
    fireEvent.click(side("Side 2").getByRole("button", { name: "Add me" }));

    expect(side("Side 2").getByText("You")).toBeInTheDocument();
    expect(side("Side 2").getByText("You were added")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add me" })).not.toBeInTheDocument();
  });

  it("can be typed when the search fails, and says when a name is too long", async () => {
    readSearchUsers.mockResolvedValue({ kind: "failed" });
    await open("Baseball");
    search("Team 2", "x".repeat(51));
    expect(side("Team 2").getByRole("alert")).toHaveTextContent("Must be 50 characters or less");
    expect(screen.queryByRole("button", { name: /^Add “/ })).not.toBeInTheDocument();
    await addTyped("Team 2", "x".repeat(50));

    expect((await savedInput()).sides[1].athletes).toEqual([{ newGuestName: "x".repeat(50) }]);
  });

  it("offers the typed name only once the search is over, so that nobody else lands under the finger", async () => {
    const answer = Promise.withResolvers<ReturnType<typeof foundPeople>>();
    readSearchUsers.mockReturnValue(answer.promise);
    await open("Baseball");
    search("Team 2", "Pri");
    await waitFor(() => expect(readSearchUsers).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Add “Pri”" })).not.toBeInTheDocument();

    answer.resolve(foundPeople(priya));
    expect(await screen.findByRole("button", { name: "Add “Pri”" })).toBeInTheDocument();
  });
});

describe("what must be fixed first", () => {
  it("is the sport, and then its format unless another sport has none", async () => {
    renderForm();
    await expectComplaints("Select a sport");
    await choose("Select a sport", "Tennis");
    await expectComplaints("Select a format");
    await choose("Select a sport", "Baseball");
    await savedInput();
  });

  it("is one person for each side in singles, too many after a change of format included", async () => {
    await open("Tennis", "Doubles");
    await addPriya("Team 1");
    await choose("Select a format", "Singles");
    const sentence = "Choose one person for each side.";
    await expectComplaints(sentence, sentence);
    const removeYou = screen.getByRole("button", { name: "Remove You" });
    expect(removeYou).toHaveFocus();
    expect(removeYou).toHaveAccessibleDescription(sentence);
    expect(removeYou).not.toHaveAttribute("aria-invalid");

    remove("Priya Shah");
    await addTyped("Side 2", "Kim");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await savedInput();
  });

  it("is one or two people for each team in doubles, and nothing any more in a team format", async () => {
    await open("Pickleball", "Doubles");
    await expectComplaints("Choose one or two people for each team.");

    await choose("Select a sport", "Baseball");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await savedInput();
  });

  it("is a name that was typed and not added, while its side has room", async () => {
    await open("Pickleball", "Doubles");
    search("Team 1", "Sam");
    search("Team 2", "Jamie");
    const sentence = "Add this name or clear it.";
    await expectComplaints(sentence, sentence);
    expect(side("Team 1").getByLabelText("Add Players")).toHaveFocus();

    await choose("Select a format", "Singles");
    await expectComplaints(sentence);
    await addTyped("Side 2", "Jamie");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect((await savedInput()).sides).toMatchObject([
      { athletes: [{ userId: "me" }] },
      { athletes: [{ newGuestName: "Jamie" }] },
    ]);
  });

  it("is half a score, together with everything else", async () => {
    await open("Tennis", "Singles");
    score("You, Set 1", "6");
    await expectComplaints(
      "Choose one person for each side.",
      "Enter a whole number from 0 to 99.",
    );
    expect(screen.getByRole("spinbutton", { name: "Side 2, Set 1" })).toBeInvalid();
    expect(screen.getByRole("spinbutton", { name: "You, Set 1" })).toBeValid();
  });

  it("is a team name that is too long, but not in singles, which have none", async () => {
    await open("Tennis", "Doubles");
    fireEvent.change(side("Team 1").getByLabelText("Team Name"), {
      target: { value: "x".repeat(51) },
    });
    await addTyped("Team 2", "Kim");
    await expectComplaints("Must be 50 characters or less");
    await choose("Select a format", "Singles");
    await savedInput();
  });
});

describe("another sport", () => {
  it("keeps the people, and the score only when it is counted the same way", async () => {
    await open("Basketball", "5v5");
    await addTyped("Team 2", "Jamie");
    score("You", "3");
    score("Jamie", "2");
    await choose("Select a sport", "Baseball");
    expect(screen.getByRole("spinbutton", { name: "Jamie" })).toHaveValue(2);

    await choose("Select a sport", "Volleyball");
    expect(screen.getByRole("spinbutton", { name: "Jamie, Set 1" })).toHaveValue(null);
  });
});

describe("a game of a group", () => {
  const groups = [tuesdayHoops, sundayTennis];
  const audience = () => screen.queryByRole("radiogroup", { name: "Who can see this" });

  it("is offered to nobody without a group", async () => {
    await open("Baseball");
    expect(screen.queryByRole("combobox", { name: "Group" })).not.toBeInTheDocument();
    expect((await savedInput()).groupId).toBeUndefined();
  });

  it("is seen only by the group when a member adds it, without a choice", async () => {
    await open("Baseball", undefined, { groups, openedFrom: tuesdayHoops });
    expect(screen.getByRole("combobox", { name: "Group" })).toHaveTextContent("Tuesday Hoops");
    expect(screen.getByText("Who can see this: Only Tuesday Hoops")).toBeInTheDocument();
    expect(audience()).not.toBeInTheDocument();

    expect(await savedInput()).toMatchObject({ groupId: "group-1", visibility: "PRIVATE" });
  });

  it("can be opened to anyone with the link by an administrator", async () => {
    await open("Baseball", undefined, { groups });
    await pickOption("Group", "Sunday Tennis");
    const names = ["Only Sunday Tennis", "Anyone with the link"];
    const choices = within(audience()!);
    expect(choices.getAllByRole("radio")).toEqual(
      names.map((name) => choices.getByRole("radio", { name })),
    );
    expect(choices.getByRole("radio", { name: names[0] })).toBeChecked();
    fireEvent.click(choices.getByRole("radio", { name: names[1] }));

    expect(await savedInput()).toMatchObject({ groupId: "group-2", visibility: "LINK" });
  });

  it("stays as it was entered after a refusal, with the choices the person has now", async () => {
    logGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    const { rerender } = renderForm({ groups, openedFrom: sundayTennis });
    await choose("Select a sport", "Baseball");
    fireEvent.click(screen.getByRole("radio", { name: "Anyone with the link" }));
    await addTyped("Team 2", "Jamie");
    const first = await savedInput();
    await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());

    const noLongerAdmin = { ...sundayTennis, canUpdate: false };
    rerender(<PlayedGameForm viewerId="me" groups={[noLongerAdmin]} openedFrom={noLongerAdmin} />);
    expect(audience()).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(logGame).toHaveBeenCalledTimes(2));
    expect(logGame.mock.calls[1][1]).toEqual({ ...first, visibility: "PRIVATE" });
  });

  it("can be chosen after the groups were read again", async () => {
    readGroupsToAddTo
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce({ kind: "loaded", data: groups });
    await open("Baseball", undefined, { groups: null });
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Group" })).toBeVisible());
    await pickOption("Group", "Tuesday Hoops");

    expect((await savedInput()).groupId).toBe("group-1");
  });

  it("is the one of the address once the field has read the groups the page could not", async () => {
    readGroupsToAddTo.mockResolvedValue({ kind: "loaded", data: groups });
    await open("Baseball", undefined, { groups: null, askedGroupId: "group-1" });

    expect(await screen.findByRole("combobox", { name: "Group" })).toHaveTextContent(
      "Tuesday Hoops",
    );
    expect(await savedInput()).toMatchObject({ groupId: "group-1", visibility: "PRIVATE" });
  });

  it("is not chosen for a person who has taken it back", async () => {
    readGroupsToAddTo.mockResolvedValue({ kind: "loaded", data: groups });
    const props = { viewerId: "me", askedGroupId: "group-1" };
    const { rerender } = renderForm({ ...props, groups, openedFrom: tuesdayHoops });
    await pickOption("Group", "None");
    rerender(<PlayedGameForm {...props} groups={null} />);
    await waitFor(() => expect(readGroupsToAddTo).toHaveBeenCalled());

    expect(await screen.findByRole("combobox", { name: "Group" })).toHaveTextContent("None");
  });

  it("is said to take no more games after a refusal, also when only the field could read the groups", async () => {
    logGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    readGroupsToAddTo
      .mockResolvedValueOnce({ kind: "loaded", data: groups })
      .mockResolvedValueOnce({ kind: "loaded", data: [sundayTennis] });
    await open("Baseball", undefined, { groups: null, askedGroupId: "group-1" });
    await screen.findByText("Who can see this: Only Tuesday Hoops");
    await savedInput();

    expect(
      await screen.findByText("You can no longer add games to this group."),
    ).toBeInTheDocument();
  });
});

describe("the people of the group", () => {
  const groups = [tuesdayHoops, sundayTennis];
  const ofTheGroup = (on: string, group = "Tuesday Hoops") =>
    within(side(on).getByRole("list", { name: group }));
  const namesIn = (list: ReturnType<typeof ofTheGroup>) =>
    list.getAllByRole("listitem").map(({ textContent }) => textContent);

  async function openInGroup(format = "5v5") {
    await open("Basketball", format, { groups, openedFrom: tuesdayHoops });
    await waitFor(() => expect(screen.getAllByRole("list", { name: "Tuesday Hoops" })).toHaveLength(2));
  }

  it("stand below the empty box, without the person and without whom they may not see", async () => {
    await openInGroup();
    expect(namesIn(ofTheGroup("Team 1"))).toEqual(["Priya Shah@priya", "Kim", "Jamie"]);
    expect(readGroupPeople).toHaveBeenCalledWith(
      { groupId: "group-1", first: 20 },
      expect.any(AbortSignal),
    );

    search("Team 1", "x");
    expect(screen.getAllByRole("list", { name: "Tuesday Hoops" })).toHaveLength(1);
  });

  it("are sent by their account, and without one as the same member", async () => {
    await openInGroup();
    fireEvent.click(ofTheGroup("Team 1").getByRole("button", { name: PRIYA }));
    expect(ofTheGroup("Team 1").getByRole("button", { name: "Kim" })).toHaveFocus();
    fireEvent.click(ofTheGroup("Team 2").getByRole("button", { name: "Jamie" }));
    expect(ofTheGroup("Team 2").getByRole("button", { name: "Kim" })).toHaveFocus();
    expect(namesIn(ofTheGroup("Team 2"))).toEqual(["Priya Shah@priyaChosen", "Kim", "JamieChosen"]);

    expect((await savedInput()).sides).toMatchObject([
      { athletes: [{ userId: "me" }, { userId: "priya-id" }] },
      { athletes: [{ memberId: "member-3" }] },
    ]);
  });

  it("come first in a search, each person once, with at most five of each kind", async () => {
    readGuests.mockResolvedValue(earlierNames("Prince"));
    const pradeep = mockFoundUser({ ...priya, id: "pradeep-id", username: "pradeep", firstName: "Pradeep" });
    readSearchUsers.mockResolvedValue(foundPeople(priya, pradeep));
    await openInGroup();
    readGroupPeople.mockResolvedValue({
      kind: "loaded",
      data: mockGroupPeople([memberPriya, { id: "member-4", name: "Capri" }]),
    });
    search("Team 2", "Pri");
    const found = within(await side("Team 2").findByRole("list", { name: "Results" }));
    expect(namesIn(found)).toEqual([
      "Priya Shah@priya",
      "Capri Tuesday Hoops",
      "Prince",
      "Pradeep Shah@pradeep",
    ]);
    const signal = expect.any(AbortSignal);
    expect(readGroupPeople).toHaveBeenLastCalledWith(
      { groupId: "group-1", nameContains: "Pri", first: 5 },
      signal,
    );
    expect(readGuests).toHaveBeenLastCalledWith({ search: "Pri", first: 5 }, signal);
    expect(readSearchUsers).toHaveBeenLastCalledWith({ input: { query: "Pri" }, first: 5 }, signal);
  });

  it.each([
    ["the group", () => readGroupPeople.mockResolvedValue({ kind: "loaded", data: mockGroupPeople([memberPriya], "next") })],
    ["earlier names", () => readGuests.mockResolvedValue({ kind: "loaded", data: { ...earlierNames("Prince").data, pageInfo: { hasNextPage: true, endCursor: "next" } } })],
    ["accounts", () => readSearchUsers.mockResolvedValue(found("priya", "Priya", "next"))],
  ])("are not all shown in a search when there are more of %s, and that is said", async (_where, answerWithMore) => {
    await openInGroup();
    search("Team 2", "Pri");
    await side("Team 2").findByRole("list", { name: "Results" });
    const more = "There are more. Type more of the name.";
    expect(screen.queryByText(more)).not.toBeInTheDocument();

    answerWithMore();
    search("Team 2", "Pr");
    expect(await side("Team 2").findByText(more)).toBeInTheDocument();
    search("Team 2", "");
    expect(screen.queryByText(more)).not.toBeInTheDocument();
  });

  it("are told apart in a search from a name of an earlier game", async () => {
    readGuests.mockResolvedValue(earlierNames("Jamie"));
    readSearchUsers.mockResolvedValue(foundPeople());
    await openInGroup();
    readGroupPeople.mockResolvedValue({
      kind: "loaded",
      data: mockGroupPeople([{ id: "member-3", name: "Jamie" }]),
    });
    search("Team 2", "Jam");

    const found = within(await side("Team 2").findByRole("list", { name: "Results" }));
    expect(found.getByRole("button", { name: "Jamie Tuesday Hoops" })).toBeInTheDocument();
    expect(found.getByRole("button", { name: "Jamie" })).toBeInTheDocument();
  });

  it("are read in pages", async () => {
    readGroupPeople.mockImplementation(async ({ after }) => ({
      kind: "loaded",
      data: after
        ? mockGroupPeople([{ id: "member-21", name: "Zoe" }])
        : mockGroupPeople([memberPriya], "cursor-20"),
    }));
    await openInGroup();
    fireEvent.click(side("Team 2").getByRole("button", { name: "Load More" }));

    expect(await ofTheGroup("Team 2").findByRole("button", { name: "Zoe" })).toBeInTheDocument();
    expect(readGroupPeople).toHaveBeenLastCalledWith({
      groupId: "group-1",
      first: 20,
      after: "cursor-20",
    });
    expect(side("Team 2").queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
  });

  it("can be loaded further when the first page has nobody to choose", async () => {
    readGroupPeople.mockImplementation(async ({ after }) => ({
      kind: "loaded",
      data: after
        ? mockGroupPeople([memberPriya])
        : mockGroupPeople([{ id: "member-5", name: null }], "cursor-20"),
    }));
    await openInGroup();
    fireEvent.click(side("Team 2").getByRole("button", { name: "Load More" }));

    expect(await ofTheGroup("Team 2").findByRole("button", { name: PRIYA })).toBeInTheDocument();
  });

  it("are each read out, also two of the same name one after the other", async () => {
    readGroupPeople.mockResolvedValue({
      kind: "loaded",
      data: mockGroupPeople([
        { id: "member-7", name: "Kim" },
        { id: "member-8", name: "Kim" },
      ]),
    });
    await openInGroup();
    fireEvent.click(ofTheGroup("Team 1").getAllByRole("button", { name: "Kim" })[0]);
    const first = side("Team 1").getByText("Kim added");
    fireEvent.click(ofTheGroup("Team 1").getByRole("button", { name: "Kim" }));

    expect(side("Team 1").getByText("Kim added")).not.toBe(first);
  });

  it("can be read again when they could not be read", async () => {
    readGroupPeople.mockResolvedValueOnce({ kind: "failed" });
    await open("Baseball", undefined, { groups, openedFrom: tuesdayHoops });
    fireEvent.click(await side("Team 1").findByRole("button", { name: "Try again" }));

    await waitFor(() => expect(ofTheGroup("Team 1").getByText("Kim")).toBeInTheDocument());
  });

  it("without an account are taken off and named when the group changes, and everybody else stays", async () => {
    await openInGroup();
    fireEvent.click(ofTheGroup("Team 1").getByRole("button", { name: PRIYA }));
    fireEvent.click(ofTheGroup("Team 1").getByRole("button", { name: "Kim" }));
    await addTyped("Team 2", "Sam");
    fireEvent.click(ofTheGroup("Team 2").getByRole("button", { name: "Jamie" }));
    await pickOption("Group", "Sunday Tennis");

    const line = "No longer chosen, because they are only in Tuesday Hoops: Kim and Jamie";
    expect(screen.getByText(line)).toBeInTheDocument();
    expect(await side("Team 2").findByRole("list", { name: "Sunday Tennis" })).toBeInTheDocument();
    await pickOption("Group", "None");
    expect(screen.queryByText(line)).not.toBeInTheDocument();
    expect((await savedInput()).sides).toMatchObject([
      { athletes: [{ userId: "me" }, { userId: "priya-id" }] },
      { athletes: [{ newGuestName: "Sam" }] },
    ]);
  });

  it("are read again after a refusal", async () => {
    logGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    await openInGroup();
    await savedInput();

    await waitFor(() => expect(readGroupPeople).toHaveBeenCalledTimes(4));
  });

  it("are neither listed nor searched once the group takes no more games, and the chosen ones stay", async () => {
    const { rerender } = renderForm({ groups, openedFrom: tuesdayHoops });
    await choose("Select a sport", "Baseball");
    await waitFor(() => expect(ofTheGroup("Team 1").getByText("Kim")).toBeInTheDocument());
    fireEvent.click(ofTheGroup("Team 1").getByRole("button", { name: "Kim" }));
    readGroupPeople.mockResolvedValue({ kind: "failed" });
    rerender(
      <PlayedGameForm viewerId="me" groups={[sundayTennis]} openedFrom={tuesdayHoops} />,
    );

    expect(screen.queryByRole("list", { name: "Tuesday Hoops" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Kim" })).toBeInTheDocument();
    await addPriya("Team 2");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect((await savedInput()).groupId).toBe("group-1");
  });

  it("are not listed either when only the field could read that the group takes no more games", async () => {
    readGroupsToAddTo.mockResolvedValue({ kind: "loaded", data: [sundayTennis] });
    renderForm({ groups: null, openedFrom: tuesdayHoops });

    expect(
      await screen.findByText("You can no longer add games to this group."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Tuesday Hoops", { selector: "p" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Tuesday Hoops" })).not.toBeInTheDocument();
  });
});

describe("what the group already has on the day", () => {
  const inGroup = { groups: [tuesdayHoops], openedFrom: tuesdayHoops, day: "2026-12-29" };
  const games = (...of: Parameters<typeof mockGroupGamesOfDay>[0]) => ({
    kind: "loaded",
    data: mockGroupGamesOfDay(of),
  });
  const links = () => screen.queryAllByRole("link").map((link) => link.textContent);

  async function pickDay(day: string) {
    fireEvent.click(screen.getByRole("button", { name: /^When did you play\?/ }));
    const cell = await waitFor(() => {
      const found = document.querySelector<HTMLElement>(`[data-day="${day}"] button`);
      expect(found).not.toBeNull();
      return found!;
    });
    fireEvent.click(cell);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T20:00:00Z") });
    return () => void vi.useRealTimers();
  });

  it("is said with each game as a link into a new tab, with its score or that it has none", async () => {
    readGroupGamesOfDay.mockResolvedValue(
      games({ sides: mockScoredSides }, { startDay: "2026-12-29" }),
    );
    renderForm(inGroup);

    expect(await screen.findByText("Tuesday Hoops has games that day:")).toBeInTheDocument();
    expect(links()).toEqual([
      "7:00 PM · Reds vs Blues · 21–18 (opens in new tab)",
      "Basketball · No score recorded (opens in new tab)",
    ]);
    const [first] = screen.getAllByRole("link");
    expect(first).toHaveAttribute("href", "/game/game-of-day-1");
    expect(first).toHaveAttribute("target", "_blank");
    expect(first).toHaveAttribute("rel", "noopener noreferrer");
    expect(readGroupGamesOfDay).toHaveBeenCalledExactlyOnceWith(
      { groupId: "group-1", day: "2026-12-29", timezone: "America/Los_Angeles" },
      expect.any(AbortSignal),
    );
  });

  it("is asked again for another day, and the answer for the day before is ignored", async () => {
    const late = Promise.withResolvers<ReturnType<typeof games>>();
    readGroupGamesOfDay.mockImplementation(({ day }) =>
      day === "2026-12-29" ? late.promise : Promise.resolve(games({})),
    );
    renderForm(inGroup);
    await pickDay("2026-12-28");
    expect(await screen.findByText("Tuesday Hoops has a game that day:")).toBeInTheDocument();
    await act(async () => late.resolve(games({ sides: mockScoredSides }, {})));

    expect(links()).toEqual(["7:00 PM · Basketball · No score recorded (opens in new tab)"]);
    expect(readGroupGamesOfDay.mock.calls.map(([{ day }]) => day)).toEqual([
      "2026-12-29",
      "2026-12-28",
    ]);
  });

  it("is not said when there is nothing or it cannot be read, and the game can be saved", async () => {
    readGroupGamesOfDay.mockResolvedValueOnce({ kind: "failed" }).mockResolvedValueOnce(games());
    renderForm(inGroup);
    await choose("Select a sport", "Baseball");
    await pickDay("2026-12-28");
    await waitFor(() => expect(readGroupGamesOfDay).toHaveBeenCalledTimes(2));

    expect(screen.queryByText(/that day:$/)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect((await savedInput()).start.date).toBe("2026-12-28");
  });
});

describe("after a save that did not work", () => {
  it("the same game is sent again with the same requestId", async () => {
    logGame.mockResolvedValueOnce({ kind: "failed" });
    await open("Baseball");
    await addTyped("Team 2", "Jamie");
    score("Jamie", "4");
    score("You", "5");
    const first = await savedInput();
    await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());

    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(logGame).toHaveBeenCalledTimes(2));
    expect(logGame.mock.calls[1][1]).toEqual(first);
  });

  it("because of something entered, says it above Save", async () => {
    logGame.mockResolvedValueOnce({
      kind: "refused",
      error: { __typename: "InputError", reference: "reference-1" },
    });
    await open("Baseball");
    await savedInput();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Check the date, the time and the people.",
    );
    expect(toast.add).not.toHaveBeenCalled();
  });
});

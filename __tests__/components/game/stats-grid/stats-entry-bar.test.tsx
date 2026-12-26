import { createActiveCellStore } from "@/components/game/stats-grid/active-cell";
import type { CellValue, Entries } from "@/components/game/stats-grid/entering";
import { gridLayout, gridMatrix } from "@/components/game/stats-grid/grid-layout";
import type { SaveAnswer, SendStats } from "@/components/game/stats-grid/stat-entry";
import { StatsEntryBar } from "@/components/game/stats-grid/stats-entry-bar";
import {
  STAT_CATEGORIES,
  type StatCategoryKey,
  type StatsFragment,
} from "@/lib/stats/categories";
import type { AnyStatRule, StatsDefinition } from "@/lib/stats/definition";
import type { UserRef } from "@/lib/types/game";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { mockBasketballStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";
import { renderWithMessages } from "../../../helpers/render-with-messages";
import { statEntryOf, StatsProviders, storeOf } from "../../../helpers/sortable-stats-grid";
import { CATEGORY_KEYS } from "../../../helpers/stat-fields";

type Answer = SaveAnswer<"BASKETBALL">;

const NO_ANSWER: Answer = { kind: "noAnswer" };

function player(id: string, displayName: string): UserRef {
  return { __typename: "User", id, displayName, username: id, profilePicture: null };
}

const maya = player("1", "Maya Lee");
const noor = player("2", "Noor Aziz");
const omar = player("3", "Omar Diaz");

function nameOf(category: StatCategoryKey, field: string): string {
  const path = `${STAT_CATEGORIES[category].definition.namespace}.${field}`.split(".");
  return path.reduce<unknown>(
    (tree, key) => (tree as Record<string, unknown>)[key],
    messages.stats.names,
  ) as string;
}

function setUp(
  category: StatCategoryKey = "BASKETBALL",
  editableRows: ReadonlySet<string> = new Set([maya.id, noor.id, omar.id]),
) {
  const store = storeOf({});
  const answers: ((answer: Answer) => void)[] = [];
  const sent: Entries[] = [];
  const send: SendStats = (_category, _id, entries) =>
    new Promise((resolve) => {
      sent.push(entries);
      answers.push(resolve as (answer: Answer) => void);
    });
  const statEntry = statEntryOf(store, [maya, noor, omar], send);
  const activeCell = createActiveCellStore({ rowKey: maya.id, targetId: "player" });
  const focusActiveCell = vi.fn();
  const definition = STAT_CATEGORIES[category].definition as unknown as StatsDefinition<
    StatsFragment<StatCategoryKey>
  >;
  const layout = gridLayout(definition);
  const matrix = gridMatrix(layout, [maya.id, noor.id, omar.id], editableRows);
  const targets = layout.targets.map((target) => ({
    ...target,
    name: nameOf(category, target.id),
  }));
  const barOf = (team: string, players: UserRef[]) => (
    <section aria-label={team}>
      <StatsEntryBar
        category={category}
        players={players}
        matrix={matrix}
        targets={targets}
        activeCell={activeCell}
        focusActiveCell={focusActiveCell}
        problemId={`problem of ${team}`}
      />
    </section>
  );
  const barsWith = (home: UserRef[]) => (
    <StatsProviders store={store} statEntry={statEntry}>
      {barOf("Home", home)}
      {barOf("Away", [omar])}
    </StatsProviders>
  );
  const { rerender } = renderWithMessages(barsWith([maya, noor]));
  return {
    answers,
    sent,
    focusActiveCell,
    tap: (name: string) =>
      act(() => fireEvent.click(within(bar()).getByRole("button", { name }))),
    enter: (user: UserRef, field: string, value: CellValue) =>
      act(() => statEntry.enter(category, user.id, field, value)),
    answer: (answer: Answer) => act(async () => answers.at(-1)!(answer)),
    event: (user: UserRef, values: Parameters<typeof mockBasketballStatsRow>[0]) =>
      act(() => store.swap({ BASKETBALL: [{ ...mockBasketballStatsRow(values), user }] })),
    removeNoor: () => {
      rerender(barsWith([maya]));
      act(() => void statEntry.keepOnly(new Set([maya.id, omar.id])));
    },
    activate: (user: UserRef, targetId: string) =>
      act(() => activeCell.set({ rowKey: user.id, targetId })),
  };
}

function bar(team = "Home") {
  return screen.getByRole("region", { name: team });
}

function said(team?: string) {
  return [...bar(team).querySelectorAll("p")].map(({ textContent }) => textContent);
}

function chosen() {
  return bar().querySelector("[aria-live]")!;
}

function spoken(team = "Home") {
  return within(bar(team)).getByRole("status");
}

function retry(team = "Home") {
  return within(bar(team)).queryByRole("button", { name: "Try again" });
}

describe("the state", () => {
  it("says nothing before something is entered", () => {
    setUp();

    expect(said()).toEqual([]);
  });

  it("goes from Saving to Saved, and speaks only the second", async () => {
    const { enter, answer } = setUp();

    enter(maya, "assists", 7);
    expect(said()).toEqual(["Saving…"]);
    expect(spoken()).toBeEmptyDOMElement();

    await answer({ kind: "saved", rows: [] });
    expect(said()).toEqual(["Saved"]);
    expect(spoken()).toHaveTextContent(/^Saved$/);
  });

  it("does not say Saved when the player of an unsaved number is removed", async () => {
    const { enter, answer, removeNoor } = setUp();
    enter(noor, "assists", 7);
    await answer(NO_ANSWER);

    removeNoor();
    expect(said()).toEqual([]);

    enter(maya, "assists", 5);
    await answer({ kind: "saved", rows: [] });
    expect(spoken()).toHaveTextContent(/^Saved$/);
  });

  it("is only about its own team", async () => {
    const { enter, answer } = setUp();

    enter(maya, "assists", 7);
    await answer(NO_ANSWER);

    expect(spoken()).toHaveTextContent(/^Not saved$/);
    expect(said("Away")).toEqual([]);
    expect(retry("Away")).toBeNull();
  });
});

describe("Retry", () => {
  it("is offered for a waiting request, sends it again and gives the focus back to the grid", async () => {
    const { answers, enter, answer, focusActiveCell } = setUp();
    enter(maya, "assists", 7);
    expect(retry()).toBeNull();
    await answer(NO_ANSWER);

    fireEvent.click(retry()!);

    expect(answers).toHaveLength(2);
    expect(said()).toEqual(["Saving…"]);
    expect(retry()).toBeNull();
    expect(focusActiveCell).toHaveBeenCalledOnce();
  });

  it("is offered also for a number that waits behind the other team's request", async () => {
    const { enter, answer } = setUp();
    enter(omar, "assists", 7);
    enter(maya, "assists", 5);

    await answer(NO_ANSWER);

    expect(spoken()).toHaveTextContent(/^Not saved$/);
    expect(retry()).toBeInTheDocument();
  });

  it("is offered also beside a broken rule, whose sentence has a line of its own and is not announced", async () => {
    const { enter, answer } = setUp();
    enter(maya, "assists", 7);
    enter(noor, "assists", 1000);

    await answer(NO_ANSWER);

    const problem = within(bar()).getByText("Noor Aziz, Assists: Enter a number from 0 to 999.");
    expect(retry()!.parentElement).not.toContainElement(problem);
    expect(problem.closest("[role=status], [aria-live]")).toBeNull();
  });

  it("is offered also when the waiting number has a wrong one on top", async () => {
    const { enter, answer } = setUp();
    enter(maya, "assists", 7);
    enter(maya, "assists", 1000);

    await answer(NO_ANSWER);

    expect(retry()).toBeInTheDocument();
  });

  it("is not offered for a broken rule alone, also when the other team's request waits", async () => {
    const { enter, answer } = setUp();
    enter(omar, "assists", 7);
    enter(maya, "assists", 1000);
    expect(retry()).toBeNull();

    await answer(NO_ANSWER);

    expect(retry()).toBeNull();
    expect(retry("Away")).toBeInTheDocument();
  });
});

describe("+ and −", () => {
  const ADD = "Add 1 to Assists for Maya Lee";
  const TAKE = "Take 1 from Assists for Maya Lee";

  function countButtons() {
    return within(bar())
      .getAllByRole("button")
      .filter(({ textContent }) => /^[+−]1$/.test(textContent));
  }

  it("adds to the chosen cell and says its new number", () => {
    const { event, activate, tap, sent } = setUp();
    event(maya, { version: 1, assists: 7 });
    activate(maya, "assists");
    expect(chosen()).toHaveTextContent("Maya Lee, Assists, 7");
    expect(chosen()).toHaveAttribute("aria-live", "off");

    act(() => within(bar()).getByRole("button", { name: ADD }).focus());
    expect(chosen()).toHaveAttribute("aria-live", "polite");
    tap(ADD);
    expect(chosen()).toHaveTextContent("Maya Lee, Assists, 8");
    tap(TAKE);

    expect(chosen()).toHaveTextContent("Maya Lee, Assists, 7");
    expect(sent).toEqual([{ [maya.id]: { assists: { shown: 8, send: { add: 1 } } } }]);
    act(() => within(bar()).getByRole("button", { name: ADD }).blur());
    expect(chosen()).toHaveAttribute("aria-live", "off");
  });

  it("counts innings by outs", () => {
    const { enter, activate, tap } = setUp("BASEBALL_PITCHING");
    enter(maya, "inningsPitched", 5.2);
    activate(maya, "inningsPitched");

    tap("Add one out to Innings pitched for Maya Lee");
    expect(chosen()).toHaveTextContent("Maya Lee, Innings pitched, 6");

    tap("Take one out from Innings pitched for Maya Lee");
    expect(chosen()).toHaveTextContent("Maya Lee, Innings pitched, 5.2");
  });

  it("stays on at a limit, where it does nothing", () => {
    const { activate, tap, sent } = setUp();
    activate(maya, "assists");

    tap(TAKE);

    expect(chosen()).toHaveTextContent("Maya Lee, Assists, no value");
    for (const button of countButtons()) {
      expect(button).not.toHaveAttribute("aria-disabled", "true");
    }
    expect(sent).toEqual([]);
  });

  it.each<[string, StatCategoryKey, UserRef, string, string]>([
    ["the name of a player", "BASKETBALL", maya, "player", ""],
    ["a worked-out stat", "BASKETBALL", maya, "points", "Maya Lee, Points, no value"],
    ["a yes/no", "BASEBALL_PITCHING", maya, "win", "Maya Lee, Win, no value"],
    ["another player's row", "BASKETBALL", noor, "assists", "Noor Aziz, Assists, no value"],
  ])("is off for %s", (_what, category, user, targetId, text) => {
    const { activate, sent } = setUp(category, new Set([maya.id]));
    activate(user, targetId);

    expect(countButtons()).toHaveLength(2);
    for (const button of countButtons()) {
      expect(button).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(button);
    }
    expect(chosen().textContent).toBe(text);
    expect(sent).toEqual([]);
  });

  it("does not send a refused − again by itself, nor on Retry once the number is 0", async () => {
    const { event, activate, tap, answer, sent } = setUp();
    event(maya, { version: 1, assists: 1 });
    activate(maya, "assists");
    tap(TAKE);

    event(maya, { version: 2, assists: 0 });
    await answer({ kind: "refused" });
    expect(spoken()).toHaveTextContent(/^Not saved$/);
    expect(sent).toHaveLength(1);

    fireEvent.click(retry()!);
    expect(bar()).toHaveTextContent("Maya Lee, Assists: Enter a number from 0 to 999.");
    expect(sent).toHaveLength(1);

    tap(ADD);
    expect(chosen()).toHaveTextContent("Maya Lee, Assists, 0");
    expect(document.getElementById("problem of Home")).toBeNull();
    expect(sent).toHaveLength(1);
  });
});

describe("a broken rule", () => {
  it("is said for the active cell first, in place of the state", () => {
    const { enter, activate } = setUp();
    enter(maya, "assists", 1000);
    enter(noor, "steals", 1000);
    const problem = () => document.getElementById("problem of Home");
    expect(problem()).toHaveTextContent(/^Maya Lee, Assists: /);
    expect(spoken()).toHaveClass("sr-only");

    activate(noor, "steals");
    expect(problem()).toHaveTextContent(/^Noor Aziz, Steals: /);

    activate(noor, "assists");
    expect(problem()).toHaveTextContent(/^Maya Lee, Assists: /);
  });

  it("goes when an event brings the number that was missing, also while a save is out", () => {
    const { enter, event } = setUp();
    enter(omar, "assists", 7);
    event(maya, { version: 1, freeThrowsAttempted: 2 });
    enter(maya, "freeThrowsMade", 3);
    expect(bar()).toHaveTextContent("Free throws made can't be more than Free throws attempted.");

    event(maya, { version: 2, freeThrowsAttempted: 4 });

    expect(said()).toEqual(["Saving…"]);
  });

  it.each<[StatCategoryKey, string, number, string]>([
    ["FOOTBALL_OFFENSIVE", "passingYards", -100, "Enter a number from \u221299 to 999."],
    ["BASEBALL_PITCHING", "inningsPitched", 1000, "Enter a number from 0 to 999."],
    ["BASEBALL_PITCHING", "inningsPitched", 6.3, "Write outs as .1 or .2."],
  ])("says what a number of %s %s may be, not %d", (category, field, value, text) => {
    const { enter } = setUp(category);

    enter(maya, field, value);

    expect(bar()).toHaveTextContent(`Maya Lee, ${nameOf(category, field)}: ${text}`);
  });

  it.each<[StatCategoryKey, string, string, string]>([
    ["BASEBALL_BATTING", "hits", "doubles", "Doubles, Triples, and Home runs together can't be more than Hits."],
    ["BASKETBALL", "freeThrowsAttempted", "freeThrowsMade", "Free throws made can't be more than Free throws attempted."],
  ])("says of %s together only what is added up", (category, limit, part, text) => {
    const { enter } = setUp(category);

    enter(maya, limit, 1);
    enter(maya, part, 2);

    expect(bar()).toHaveTextContent(text);
  });

  const RULES = CATEGORY_KEYS.flatMap((category) => {
    const rules: readonly AnyStatRule[] = STAT_CATEGORIES[category].definition.rules;
    return rules.map((rule) => {
      const fields = rule.kind === "notMore" ? [...rule.parts, rule.limit] : rule.flags;
      return { category, rule, fields };
    });
  });

  it.each(RULES)("names every stat of the rule of $category about $fields", ({ category, rule, fields }) => {
    const { enter } = setUp(category);

    if (rule.kind === "notMore") {
      enter(maya, rule.limit, 1);
      enter(maya, rule.parts[0], 2);
    } else {
      enter(maya, rule.flags[0], true);
      enter(maya, rule.flags[1], true);
    }

    const sentence = document.getElementById("problem of Home")!.textContent.split(": ")[1];
    expect(sentence).toMatch(rule.kind === "notMore" ? /can't be more than/ : /^Only one of/);
    for (const field of fields) expect(sentence).toContain(nameOf(category, field));
  });
});

import { createActiveCellStore } from "@/components/game/stats-grid/active-cell";
import type { CellValue } from "@/components/game/stats-grid/entering";
import { gridLayout } from "@/components/game/stats-grid/grid-layout";
import type { SaveAnswer, SendStats } from "@/components/game/stats-grid/stat-entry";
import { StatsEntryBar } from "@/components/game/stats-grid/stats-entry-bar";
import { STAT_CATEGORIES, type StatCategoryKey } from "@/lib/stats/categories";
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

function setUp(category: StatCategoryKey = "BASKETBALL") {
  const store = storeOf({});
  const answers: ((answer: Answer) => void)[] = [];
  const send: SendStats = () =>
    new Promise((resolve) => {
      answers.push(resolve as (answer: Answer) => void);
    });
  const statEntry = statEntryOf(store, [maya, noor, omar], send);
  const activeCell = createActiveCellStore({ rowKey: maya.id, targetId: "player" });
  const focusActiveCell = vi.fn();
  const definition = STAT_CATEGORIES[category].definition as StatsDefinition<never>;
  const targets = gridLayout(definition).targets.map((target) => ({
    ...target,
    name: nameOf(category, target.id),
  }));
  const barOf = (team: string, players: UserRef[]) => (
    <section aria-label={team}>
      <StatsEntryBar
        category={category}
        players={players}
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
    focusActiveCell,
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

function spoken(team = "Home") {
  return within(bar(team)).getByRole("status");
}

function retry(team = "Home") {
  return within(bar(team)).queryByRole("button", { name: "Try again" });
}

describe("the state", () => {
  it("says nothing before something is entered", () => {
    setUp();

    expect(bar()).toHaveTextContent(/^$/);
  });

  it("goes from Saving to Saved, and speaks only the second", async () => {
    const { enter, answer } = setUp();

    enter(maya, "assists", 7);
    expect(bar()).toHaveTextContent(/^Saving…$/);
    expect(spoken()).toBeEmptyDOMElement();

    await answer({ kind: "saved", rows: [] });
    expect(bar()).toHaveTextContent(/^Saved$/);
    expect(spoken()).toHaveTextContent(/^Saved$/);
  });

  it("does not say Saved when the player of an unsaved number is removed", async () => {
    const { enter, answer, removeNoor } = setUp();
    enter(noor, "assists", 7);
    await answer(NO_ANSWER);

    removeNoor();
    expect(bar()).toHaveTextContent(/^$/);

    enter(maya, "assists", 5);
    await answer({ kind: "saved", rows: [] });
    expect(spoken()).toHaveTextContent(/^Saved$/);
  });

  it("is only about its own team", async () => {
    const { enter, answer } = setUp();

    enter(maya, "assists", 7);
    await answer(NO_ANSWER);

    expect(spoken()).toHaveTextContent(/^Not saved$/);
    expect(bar("Away")).toHaveTextContent(/^$/);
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
    expect(bar()).toHaveTextContent(/^Saving…$/);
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

    expect(bar()).toHaveTextContent(/^Saving…$/);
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

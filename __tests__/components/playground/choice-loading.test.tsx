import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const push = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/games",
  useRouter: () => ({ push }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

import { ChosenContent } from "@/components/playground/choice-loading";
import { SendStatus } from "@/components/playground/send-status";
import { LatestParamsProvider, useLatestParams } from "@/hooks/use-latest-params";

const UPDATED = "Content updated";

let open: (page: string) => void;

function Choices({ onPush }: { onPush: (page: string) => void }) {
  const { changeParams } = useLatestParams();
  return ["first", "second", "broken"].map((page) => (
    <button
      key={page}
      onClick={() => {
        open = onPush;
        changeParams({ page });
      }}
    >
      {page}
    </button>
  ));
}

function Page() {
  const [page, setPage] = useState("start");
  return (
    <LatestParamsProvider>
      <Choices onPush={setPage} />
      {page === "broken" ? "could not load" : <ChosenContent key={page}>list {page}</ChosenContent>}
    </LatestParamsProvider>
  );
}

function choose(page: string) {
  const arrives = Promise.withResolvers<void>();
  push.mockImplementationOnce(() => {
    open(page);
    return arrives.promise;
  });
  fireEvent.click(screen.getByRole("button", { name: page }));
  return () => act(async () => arrives.resolve());
}

beforeEach(() => {
  push.mockReset();
  renderWithMessages(
    <>
      <Page />
      <SendStatus />
    </>,
  );
});

it("says after each choice, once its content is there, that the content was updated", async () => {
  expect(screen.queryByText(UPDATED)).not.toBeInTheDocument();

  for (const page of ["first", "second"]) {
    const arrive = choose(page);
    expect(screen.queryByText(UPDATED)).not.toBeInTheDocument();

    await arrive();
    expect(screen.getByText(`list ${page}`)).toBeInTheDocument();
    expect(screen.getByText(UPDATED).closest("[aria-live=polite]")).toBeInTheDocument();
  }
});

it("does not say so when the content could not be loaded", async () => {
  await choose("broken")();

  expect(screen.getByText("could not load")).toBeInTheDocument();
  expect(screen.queryByText(UPDATED)).not.toBeInTheDocument();
});

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuthMutate, mockToastAdd } = vi.hoisted(() => ({
  mockAuthMutate: vi.fn(),
  mockToastAdd: vi.fn(),
}));

vi.mock("@/lib/graphql-request", () => ({ authMutate: mockAuthMutate, authQuery: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: mockToastAdd } }));

import { EditableBiography } from "@/components/profile/editable-biography";
import { EditableDisplayName } from "@/components/profile/editable-display-name";
import { renderWithMessages } from "../../helpers/render-with-messages";

const REFUSAL = "Invalid value.";

beforeEach(() => {
  mockAuthMutate.mockResolvedValue({
    data: {
      updateUser: {
        __typename: "InvalidInputError",
        message: REFUSAL,
        field: null,
        code: "ANY_CODE",
      },
    },
  });
});

function submit(label: string, value: string) {
  fireEvent.click(screen.getByRole("button", { name: label }));
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
}

async function expectRefusalShown(label: string, value: string) {
  await waitFor(() =>
    expect(mockToastAdd).toHaveBeenCalledWith({ title: REFUSAL, type: "error" }),
  );
  expect(mockToastAdd).toHaveBeenCalledTimes(1);
  const field = screen.getByRole("textbox", { name: label });
  await waitFor(() => expect(field).toBeEnabled());
  expect(field).toHaveValue(value);
  expect(screen.getByText(REFUSAL)).toBeInTheDocument();
}

describe("a profile change the server refuses", () => {
  it("keeps the display name open for another try and says why", async () => {
    renderWithMessages(<EditableDisplayName initialDisplayName="Alice" />);

    submit("Edit display name", "Alicia");

    await expectRefusalShown("Edit display name", "Alicia");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { name: "Alice" })).toBeInTheDocument();
  });

  it("keeps the biography open for another try and says why", async () => {
    renderWithMessages(<EditableBiography initialBiography="Old bio" />);

    submit("Edit biography", "New bio");

    await expectRefusalShown("Edit biography", "New bio");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Old bio")).toBeInTheDocument();
  });
});

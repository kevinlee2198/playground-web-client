import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../../helpers/accepted-token"));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));

import {
  AddGameMediaLinkDocument,
  DeleteGameMediaDocument,
  ResolveUrlDocument,
} from "@/features/game-page/media/media-actions.generated";
import {
  addGameMediaLink,
  deleteGameMedia,
  resolveUrl,
} from "@/features/game-page/media/media-actions";
import { describeChange, stubBackend } from "../../../helpers/game-action";

const LINK = "https://example.com/v1";

stubBackend();

describeChange("resolveUrl", {
  call: (owner) => resolveUrl(owner, LINK, "7"),
  document: ResolveUrlDocument,
  answer: {
    resolveUrl: {
      __typename: "ResolveUrlResponse",
      type: "VIDEO",
      source: "YOUTUBE",
      resolvedUrl: LINK,
      title: null,
      description: "The last two minutes",
      thumbnailUrl: null,
    },
  },
  input: { url: LINK, gameId: "7" },
  refreshes: false,
  checksInput: true,
});

describeChange("addGameMediaLink", {
  call: (owner) => addGameMediaLink(owner, LINK, "7"),
  document: AddGameMediaLinkDocument,
  answer: { addGameMediaLink: { __typename: "AddGameMediaLinkResponse" } },
  input: { url: LINK, gameId: "7" },
  checksInput: true,
});

describeChange("deleteGameMedia", {
  call: (owner) => deleteGameMedia(owner, "v1"),
  document: DeleteGameMediaDocument,
  answer: { deleteGameMedia: { __typename: "DeleteGameMediaResponse" } },
  input: { id: "v1" },
});

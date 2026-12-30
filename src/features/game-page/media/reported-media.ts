import type { Reported } from "@/features/report/report-form";
import type { GameMediaFragment } from "./game-media.generated";

const THINGS = {
  ImageMedia: "picture",
  VideoMedia: "video",
  LinkMedia: "link",
} as const satisfies Record<GameMediaFragment["__typename"], Reported["thing"]>;

export function thingOf(media: GameMediaFragment) {
  return THINGS[media.__typename];
}

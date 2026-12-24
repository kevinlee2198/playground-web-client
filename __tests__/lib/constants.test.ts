import { describe, it, expect } from "vitest";
import {
  getFormatFromMetadata,
  getSportBgClass,
  getSportFgClass,
  getSportMaxParticipants,
  getSportParticipationType,
  getSportWashClass,
  isKnownSport,
  ParticipationType,
  SportFormat,
  StatusesByChoice,
} from "@/lib/constants";
import { unknownSport } from "../helpers/unknown-sport";

describe("the status filter", () => {
  it("asks for the statuses of each choice", () => {
    expect(StatusesByChoice).toEqual({
      SCHEDULED: ["SCHEDULED"],
      IN_PROGRESS: ["IN_PROGRESS"],
      COMPLETE: ["COMPLETE", "FINALIZED"],
      CANCELLED: ["CANCELLED"],
      FORFEITED: ["FORFEITED"],
    });
  });
});

describe("SportFormat", () => {
  it("lists every sport's formats once", () => {
    expect(Object.values(SportFormat)).toEqual([
      "FIVE_ON_FIVE",
      "THREE_ON_THREE",
      "FLAG_FOOTBALL",
      "AMERICAN_FOOTBALL",
      "SINGLES",
      "DOUBLES",
      "INDOOR",
      "BEACH",
    ]);
  });
});

describe("values from a newer server", () => {
  it("knows its own sports only", () => {
    expect(isKnownSport("TENNIS")).toBe(true);
    expect(isKnownSport("CRICKET")).toBe(false);
    expect(isKnownSport("constructor")).toBe(false);
    expect(isKnownSport(undefined)).toBe(false);
  });

  it("gives an unknown sport the neutral surface and the default sides", () => {
    const { sportType } = unknownSport;

    expect(getSportBgClass(sportType)).toBe("bg-card");
    expect(getSportWashClass(sportType)).toBe("bg-card");
    expect(getSportFgClass(sportType)).toBe("text-foreground");
    expect(getSportParticipationType(sportType, null)).toBe(ParticipationType.TEAM);
    expect(getSportMaxParticipants(sportType, null)).toBe(2);
  });

  it("reads an unknown format or metadata type as no format", () => {
    expect(
      getFormatFromMetadata({ __typename: "TennisGameMetadata", tennisFormat: "MIXED" }),
    ).toBeNull();
    expect(getFormatFromMetadata(unknownSport.metadata)).toBeNull();
  });
});

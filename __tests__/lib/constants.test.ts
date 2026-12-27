import { readFileSync } from "node:fs";
import { assertEnumType, assertInputObjectType, buildSchema, getNamedType } from "graphql";
import { describe, it, expect } from "vitest";
import { SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import {
  getFormatFromMetadata,
  getFormats,
  getSportBgClass,
  getSportFgClass,
  getSportMaxParticipants,
  getSportParticipationType,
  getSportWashClass,
  isKnownSport,
  ParticipationType,
  StatusesByChoice,
} from "@/lib/constants";
import { unknownSport } from "../helpers/unknown-sport";

describe("the status filter", () => {
  it("asks for the statuses of each choice", () => {
    expect(StatusesByChoice).toEqual({
      SCHEDULED: ["SCHEDULED"],
      IN_PROGRESS: ["IN_PROGRESS"],
      COMPLETE: ["COMPLETE", "FINALIZED", "FORFEITED"],
      CANCELLED: ["CANCELLED"],
    });
  });
});

describe("a sport's format", () => {
  const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));
  const sports = assertInputObjectType(schema.getType("GameSportInput")).getFields();

  it.each(Object.values(SportType))("is offered with every other the backend has for %s", (sport) => {
    const { format } = assertInputObjectType(sports[sport.toLowerCase()].type).getFields();
    const formats = format ? assertEnumType(getNamedType(format.type)).getValues() : [];

    expect(getFormats(sport).toSorted()).toEqual(formats.map(({ name }) => name).toSorted());
  });

  it("is played by two teams, or by two people in singles", () => {
    const sides = Object.values(SportType).flatMap((sport) =>
      getFormats(sport).map((format) => [
        format,
        getSportParticipationType(sport, format),
        getSportMaxParticipants(sport, format),
      ]),
    );

    expect(sides).toEqual(
      sides.map(([format]) => [format, format === "SINGLES" ? "INDIVIDUAL" : "TEAM", 2]),
    );
  });

  it.each(Object.values(SportType).flatMap((sport) => getFormats(sport).map((format) => [sport, format])))(
    "is read from the settings of a %s game: %s",
    (sport, format) => {
      const metadata = {
        __typename: `${sport[0]}${sport.slice(1).toLowerCase()}GameMetadata`,
        [`${sport.toLowerCase()}Format`]: format,
      } as unknown as GameMetadataFragment;

      expect(getFormatFromMetadata(metadata)).toBe(format);
    },
  );
});

describe("the colours of a sport", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  const linesOf = (block: string) =>
    css.split(`\n${block} {\n`)[1].split("\n}")[0].split("\n").map((line) => line.trim());
  const theme = linesOf("@theme inline");
  const schemes = [linesOf(":root"), linesOf(".dark")];

  it.each(Object.values(SportType))("has every colour its classes name, light and dark: %s", (sport) => {
    const classes = [getSportBgClass(sport), getSportFgClass(sport), getSportWashClass(sport)];
    const colours = classes.map((names) => /-(sport-[\w-]+)/.exec(names)?.[1]);

    for (const colour of colours) {
      expect(theme).toContain(`--color-${colour}: var(--${colour});`);
      for (const scheme of schemes) {
        expect(scheme).toContainEqual(expect.stringContaining(`--${colour}: `));
      }
    }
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
      getFormatFromMetadata({
        __typename: "TennisGameMetadata",
        tennisFormat: "MIXED" as never,
        tennisBestOf: null,
        tiebreakFinalSet: null,
      }),
    ).toBeNull();
    expect(getFormatFromMetadata(unknownSport.metadata)).toBeNull();
  });
});

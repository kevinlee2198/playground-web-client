import {
  draftSchema,
  isEntered,
  type ScoreDraft,
  toSideScores,
} from "@/features/game-page/scoreboard/score-draft";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import type { ScoreIssue } from "@/features/game-page/scoreboard/score-rows";
import type { GameVisibility, SportType } from "@/graphql/enums.generated";
import type { LogGameAthleteInput, LogGameInput } from "@/graphql/inputs.generated";
import type { Translator } from "@/i18n/translator";
import {
  getFormats,
  NOTE_MAX_LENGTH,
  SportFormat,
  SportTypeConfig,
  TYPED_NAME_MAX_LENGTH,
} from "@/lib/constants";
import { type PickedPlace, placeInputOf } from "@/lib/place";
import { sportInput } from "./sport-input";

const MOST_ON_A_TEAM = 50;

export interface ChosenPerson {
  id: string;
  name: string;
  athlete: LogGameAthleteInput;
}

export interface PlayedSide {
  name: string;
  people: ChosenPerson[];
  typed: string;
}

export interface PlayedGame {
  sportType: SportType;
  format: SportFormat | undefined;
  day: string;
  time: string | null;
  sides: PlayedSide[];
  score: ScoreDraft | null;
  place: PickedPlace | null;
  court: string;
  description: string;
  group: GroupToAddToFragment | null;
  visibility: GameVisibility | undefined;
}

export function isSingles(format: SportFormat | undefined): boolean {
  return format === SportFormat.SINGLES;
}

export function placesOnSide(format: SportFormat | undefined): number {
  switch (format) {
    case SportFormat.SINGLES:
      return 1;
    case SportFormat.DOUBLES:
      return 2;
    default:
      return MOST_ON_A_TEAM;
  }
}

type Complaints = Partial<
  Record<
    | "sportType"
    | "format"
    | "time"
    | "score"
    | "description"
    | `sides[${number}].${keyof PlayedSide}`,
    ScoreIssue[]
  >
>;

export function complaintsAbout(
  { sportType, format, time, sides, score, description }: PlayedGame,
  t: Translator,
): { fields: Complaints } | undefined {
  const fields: Complaints = {};
  const isTimeUnfinished = time === null;
  if (isTimeUnfinished) fields.time = [{ message: t("game.played.timeUnfinished") }];
  if (description.trim().length > NOTE_MAX_LENGTH) {
    fields.description = [{ message: t("common.errors.tooLong", { max: NOTE_MAX_LENGTH }) }];
  }
  if (!sportType) {
    fields.sportType = [{ message: t("game.form.selectSport") }];
  } else if (!format && getFormats(sportType).length > 0) {
    fields.format = [{ message: t("game.form.selectFormat") }];
  }

  const places = placesOnSide(format);
  for (const [index, { name, people, typed }] of sides.entries()) {
    if (!isSingles(format) && name.trim().length > TYPED_NAME_MAX_LENGTH) {
      const message = t("common.errors.tooLong", { max: TYPED_NAME_MAX_LENGTH });
      fields[`sides[${index}].name`] = [{ message }];
    }
    if (people.length < places && typed.trim()) {
      fields[`sides[${index}].typed`] = [{ message: t("game.played.nameNotAdded") }];
    } else if (places < MOST_ON_A_TEAM && (people.length === 0 || people.length > places)) {
      const message = t(places === 1 ? "game.played.onePerSide" : "game.played.oneOrTwoPerTeam");
      fields[`sides[${index}].people`] = [{ message }];
    }
  }

  if (sportType && score && isEntered(score)) {
    const { error } = draftSchema(SportTypeConfig[sportType].score, t).safeParse(score);
    if (error) fields.score = error.issues;
  }
  return Object.keys(fields).length > 0 ? { fields } : undefined;
}

export function playedGameInput(
  {
    sportType,
    format,
    day,
    time,
    sides,
    score,
    place,
    court,
    description,
    group,
    visibility,
  }: PlayedGame & { visibility: GameVisibility },
  requestId: string,
  timeZone: string,
  t: Translator,
): LogGameInput {
  const scores =
    score && isEntered(score)
      ? toSideScores(draftSchema(SportTypeConfig[sportType].score, t).parse(score))
      : [];

  return {
    requestId,
    sport: sportInput(sportType, format, {}),
    start: { date: day, at: time ? `${day}T${time}` : undefined, timeZone },
    sides: sides.map(({ name, people }, index) => {
      const nameIfEmpty =
        people.length === 0 ? t("game.played.team", { number: index + 1 }) : undefined;
      return {
        name: isSingles(format) ? undefined : name.trim() || nameIfEmpty,
        athletes: people.map(({ athlete }) => athlete),
        score: scores.at(index),
      };
    }),
    place: place ? placeInputOf(place) : undefined,
    court: court || undefined,
    description: description.trim() || undefined,
    groupId: group?.id,
    visibility,
  };
}

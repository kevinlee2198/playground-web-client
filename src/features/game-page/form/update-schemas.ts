import {
  GameKind,
  GameVisibility,
  PickleballScoringType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type {
  GameMetadataInput,
  PlaceInput,
  UpdateGameInput,
} from "@/graphql/inputs.generated";
import { z } from "zod";

const ownPlaceSchema = z.strictObject({
  name: z.string().nullish(),
  address: z
    .strictObject({
      street: z.string().nullish(),
      city: z.string(),
      state: z.string().nullish(),
      postalCode: z.string().nullish(),
      country: z.string(),
    })
    .nullish(),
  coordinates: z
    .strictObject({ latitude: z.number(), longitude: z.number() })
    .nullish(),
});

const placeSchema = z.union([
  z.strictObject({ venueId: z.string() }),
  z.strictObject({
    map: z.strictObject({ mapPlaceId: z.string(), place: ownPlaceSchema }),
  }),
  z.strictObject({ own: ownPlaceSchema }),
]) satisfies z.ZodType<PlaceInput>;

type SettingsOf<Sport extends keyof GameMetadataInput> = NonNullable<GameMetadataInput[Sport]>;

const METADATA_SCHEMAS = {
  baseball: z.strictObject({
    baseball: z.strictObject({ innings: z.int().nullish() }),
  }),
  basketball: z.strictObject({
    basketball: z.strictObject({
      periods: z.int().nullish(),
    }),
  }),
  tennis: z.strictObject({
    tennis: z.strictObject({
      bestOf: z.int().nullish(),
      tiebreakFinalSet: z.boolean().nullish(),
    }),
  }),
  football: z.strictObject({
    football: z.strictObject({
      periods: z.int().nullish(),
    }),
  }),
  pickleball: z.strictObject({
    pickleball: z.strictObject({
      bestOf: z.int().nullish(),
      pointsPerGame: z.int().nullish(),
      winByTwo: z.boolean().nullish(),
      scoringType: z.enum(PickleballScoringType).nullish(),
    }),
  }),
  volleyball: z.strictObject({
    volleyball: z.strictObject({
      bestOf: z.int().nullish(),
      pointsPerSet: z.int().nullish(),
      pointsPerFinalSet: z.int().nullish(),
      winByTwo: z.boolean().nullish(),
    }),
  }),
  soccer: z.strictObject({
    soccer: z.strictObject({
      periods: z.int().nullish(),
      minutesPerPeriod: z.int().nullish(),
    }),
  }),
} satisfies {
  [Sport in keyof GameMetadataInput]-?: {
    shape: Record<Sport, { shape: Record<keyof SettingsOf<Sport>, z.ZodType> }>;
  };
};

const gameMetadataSchema = z.union(
  Object.values(METADATA_SCHEMAS),
) satisfies z.ZodType<GameMetadataInput>;

export const updateGameSchema = z.strictObject({
  id: z.string().min(1),
  description: z.string().nullish(),
  localStart: z.string().optional(),
  place: placeSchema.nullish(),
  court: z.string().nullish(),
  metadata: gameMetadataSchema.optional(),
  visibility: z.enum(GameVisibility).optional(),
  statEntryMode: z.enum(StatEntryMode).optional(),
  places: z.int().positive().nullish(),
  kind: z.enum(GameKind).optional(),
  groupId: z.string().nullish(),
} satisfies Record<keyof UpdateGameInput, z.ZodType>);

export type GameUpdate = z.infer<typeof updateGameSchema>;

import {
  BasketballFormat,
  FootballFormat,
  GameVisibility,
  PickleballFormat,
  PickleballScoringType,
  StatEntryMode,
  TennisFormat,
  VolleyballFormat,
} from "@/graphql/enums.generated";
import type {
  GameMetadataInput,
  LocationInput,
  UpdateGameInput,
} from "@/graphql/inputs.generated";
import { z } from "zod";

const locationSchema = z.strictObject({
  name: z.string().nullish(),
  address: z.strictObject({
    street: z.string().nullish(),
    city: z.string(),
    state: z.string().nullish(),
    postalCode: z.string().nullish(),
    country: z.string(),
  }),
  coordinates: z
    .strictObject({ latitude: z.number(), longitude: z.number() })
    .nullish(),
}) satisfies z.ZodType<LocationInput>;

type SettingsOf<Sport extends keyof GameMetadataInput> = NonNullable<GameMetadataInput[Sport]>;

const METADATA_SCHEMAS = {
  baseball: z.strictObject({
    baseball: z.strictObject({ innings: z.int().nullish() }),
  }),
  basketball: z.strictObject({
    basketball: z.strictObject({
      format: z.enum(BasketballFormat).nullish(),
      periods: z.int().nullish(),
    }),
  }),
  tennis: z.strictObject({
    tennis: z.strictObject({
      format: z.enum(TennisFormat).nullish(),
      bestOf: z.int().nullish(),
      tiebreakFinalSet: z.boolean().nullish(),
    }),
  }),
  football: z.strictObject({
    football: z.strictObject({
      format: z.enum(FootballFormat).nullish(),
      periods: z.int().nullish(),
    }),
  }),
  pickleball: z.strictObject({
    pickleball: z.strictObject({
      format: z.enum(PickleballFormat).nullish(),
      bestOf: z.int().nullish(),
      pointsPerGame: z.int().nullish(),
      winByTwo: z.boolean().nullish(),
      scoringType: z.enum(PickleballScoringType).nullish(),
    }),
  }),
  volleyball: z.strictObject({
    volleyball: z.strictObject({
      format: z.enum(VolleyballFormat).nullish(),
      bestOf: z.int().nullish(),
      pointsPerSet: z.int().nullish(),
      pointsPerFinalSet: z.int().nullish(),
      winByTwo: z.boolean().nullish(),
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
  location: locationSchema.nullish(),
  metadata: gameMetadataSchema.optional(),
  visibility: z.enum(GameVisibility).optional(),
  statEntryMode: z.enum(StatEntryMode).optional(),
} satisfies Record<keyof UpdateGameInput, z.ZodType>);

export type GameUpdate = z.infer<typeof updateGameSchema>;

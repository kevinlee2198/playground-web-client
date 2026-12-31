import type { GameRules } from "@/features/game/game-rules";
import {
  BasketballFormat,
  FootballFormat,
  PickleballFormat,
  SoccerFormat,
  SportType,
  TennisFormat,
  VolleyballFormat,
} from "@/graphql/enums.generated";
import type { GameSportInput } from "@/graphql/inputs.generated";
import type { SportFormat } from "@/lib/constants";
import { z } from "zod";

export function sportInput(
  sportType: SportType,
  format: SportFormat | undefined,
  rules: Partial<GameRules>,
): GameSportInput {
  switch (sportType) {
    case SportType.BASEBALL:
      return { baseball: rules };
    case SportType.BASKETBALL:
      return { basketball: { format: z.enum(BasketballFormat).parse(format), ...rules } };
    case SportType.FOOTBALL:
      return { football: { format: z.enum(FootballFormat).parse(format), ...rules } };
    case SportType.PICKLEBALL:
      return { pickleball: { format: z.enum(PickleballFormat).parse(format), ...rules } };
    case SportType.TENNIS:
      return { tennis: { format: z.enum(TennisFormat).parse(format), ...rules } };
    case SportType.VOLLEYBALL:
      return { volleyball: { format: z.enum(VolleyballFormat).parse(format), ...rules } };
    case SportType.SOCCER:
      return { soccer: { format: z.enum(SoccerFormat).parse(format), ...rules } };
  }
}

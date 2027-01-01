import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { SportIcon } from "@/features/game/sport-icon";
import type { SportType } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import { CardLink } from "./card-link";

interface CommunityLinkProps {
  href: string;
  name: string;
  sportType: SportType | null;
  detail?: string | null;
}

export function CommunityLink({ href, name, sportType, detail }: CommunityLinkProps) {
  const t = useTranslations("sports");
  const details = [sportType && t(sportType), detail].filter(Boolean);

  return (
    <CardLink href={href}>
      {sportType ? <SportIcon sportType={sportType} className="shrink-0" /> : null}
      <div className="min-w-0">
        <TypographyP className="font-medium wrap-anywhere">{name}</TypographyP>
        {details.length > 0 ? (
          <TypographyMuted className="wrap-anywhere">{details.join(" · ")}</TypographyMuted>
        ) : null}
      </div>
    </CardLink>
  );
}

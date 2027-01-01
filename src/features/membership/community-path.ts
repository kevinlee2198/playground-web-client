import { CommunityKind } from "@/graphql/enums.generated";
import type { CommunityLinkFragment } from "./community-path.generated";

export function communityPath({ id, kind }: CommunityLinkFragment): string | null {
  switch (kind) {
    case CommunityKind.GROUP:
      return `/group/${id}`;
    case CommunityKind.LEAGUE:
      return `/league/${id}`;
    case CommunityKind.ORGANIZATION:
      return null;
  }
}

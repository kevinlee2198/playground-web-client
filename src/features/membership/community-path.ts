import { CommunityKind } from "@/graphql/enums.generated";

export function communityPath({ id, kind }: { id: string; kind: CommunityKind }): string | null {
  switch (kind) {
    case CommunityKind.GROUP:
      return `/group/${id}`;
    case CommunityKind.LEAGUE:
      return `/league/${id}`;
    case CommunityKind.ORGANIZATION:
      return null;
  }
}

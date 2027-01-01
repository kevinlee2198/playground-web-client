import { PageLoadError } from "@/components/playground/page-load-error";
import { People } from "./people";
import { loadMembers, type PeopleOf } from "./reads/load-members";

interface PeoplePartProps {
  of: PeopleOf;
  headingId: string;
}

export async function PeoplePart({ of, headingId }: PeoplePartProps) {
  const members = await loadMembers(of);
  if (members.kind !== "loaded") return <PageLoadError headingId={headingId} />;
  return <People key={Object.values(of).join()} of={of} firstPage={members.data} />;
}

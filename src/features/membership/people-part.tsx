import { PageLoadError } from "@/components/playground/page-load-error";
import { People, type PeopleProps } from "./people";
import { loadMembers } from "./reads/load-members";
import { PEOPLE_AT_ONCE } from "./reads/people-at-once";

export async function PeoplePart(props: Omit<PeopleProps, "firstPage">) {
  const members = await loadMembers({ ...props.of, first: PEOPLE_AT_ONCE });
  if (members.kind !== "loaded") return <PageLoadError headingId={props.headingId} />;
  return <People key={Object.values(props.of).join()} {...props} firstPage={members.data} />;
}

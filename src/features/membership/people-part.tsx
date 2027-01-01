import { PageLoadError } from "@/components/playground/page-load-error";
import { People, type PeopleProps } from "./people";
import { loadMembers } from "./reads/load-members";

export async function PeoplePart(props: Omit<PeopleProps, "firstPage">) {
  const members = await loadMembers(props.of);
  if (members.kind !== "loaded") return <PageLoadError headingId={props.headingId} />;
  return <People key={Object.values(props.of).join()} {...props} firstPage={members.data} />;
}

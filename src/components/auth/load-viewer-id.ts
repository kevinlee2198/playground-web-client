import { readFor } from "@/lib/graphql/read-for";
import { ViewerIdDocument } from "./viewer-id.generated";

export function loadViewerId() {
  return readFor("person", ViewerIdDocument, {}, ({ me }) => me.id);
}

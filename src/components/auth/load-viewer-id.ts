import { readFor } from "@/lib/graphql/read-for";
import { ViewerIdDocument } from "./viewer-id.generated";

export const loadViewerId = () => readFor("person", ViewerIdDocument, {}, ({ me }) => me.id);

import { readFor, readRoute } from "@/lib/graphql/read-for";
import { NotificationsDocument, type NotificationsQueryVariables } from "@/features/notifications/reads/notifications.generated";

export const GET = readRoute((variables: NotificationsQueryVariables) =>
  readFor("person", NotificationsDocument, variables, ({ notifications }) => notifications),
);

import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";

export default async function BlockedUsersPage() {
  redirect({ href: "/settings/privacy", locale: await getLocale() });
}

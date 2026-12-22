import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";

export default async function SettingsPage() {
  redirect({ href: "/settings/display", locale: await getLocale() });
}

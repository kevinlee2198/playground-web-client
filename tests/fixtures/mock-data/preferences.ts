import type { PreferencesFieldsFragment } from "@/app/[locale]/settings/settings.generated";

export function mockPreferencesResponse(
  overrides?: Partial<PreferencesFieldsFragment>,
) {
  const preferences: PreferencesFieldsFragment = {
    measurementUnit: "METRIC",
    notificationsEnabled: true,
    emailDigestFrequency: "WEEKLY",
    profileVisibility: "PUBLIC",
    showOnlineStatus: true,
    showGameHistory: true,
    showStatistics: true,
    preferredSports: ["BASEBALL", "BASKETBALL"],
    ...overrides,
  };
  return { data: { me: { preferences } } };
}

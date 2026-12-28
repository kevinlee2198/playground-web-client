import type { PreferencesFieldsFragment } from "@/features/settings/settings.generated";

export function mockPreferencesResponse(
  overrides?: Partial<PreferencesFieldsFragment>,
) {
  const preferences: PreferencesFieldsFragment = {
    profileVisibility: "PUBLIC",
    showGameHistory: true,
    ...overrides,
  };
  return { data: { me: { preferences } } };
}

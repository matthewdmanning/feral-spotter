/**
 * features/settings/hooks/useSettingsSummaries.ts
 * The current value shown under each Settings hub row, so the hub reads at
 * a glance without opening a page.
 */

import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { useAnalyticsChoice } from '@/src/features/settings/hooks/useAnalyticsChoice'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { useDevicePreferencesStore } from '@/src/shared/hooks/useDevicePreferencesStore'

export function useSettingsSummaries() {
  const email = useAuthStore((s) => s.user?.email ?? undefined)
  const analytics = useAnalyticsChoice()
  const themeMode = useDevicePreferencesStore((s) => s.themeMode)
  return {
    account: email,
    privacy: analytics.on
      ? settingsCopy.analyticsOnSummary
      : settingsCopy.analyticsOffSummary,
    preferences: settingsCopy.themeSummary[themeMode],
  }
}

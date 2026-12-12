/**
 * features/settings/config/buildVisibility.ts
 * Which Settings controls a build shows: one rule of feature flag and
 * platform for the Photos toggles and capture priority.
 */

import type { FeatureFlag } from '@/src/shared/config/constants'

export type BuildPlatform = 'android' | 'ios'

export interface BuildRule {
  /** The feature flag that must be on. null shows always. */
  flag: FeatureFlag | null
  /** The platforms that show it. null shows on every platform. */
  platforms: readonly BuildPlatform[] | null
}

export function shownInBuild(
  rule: BuildRule,
  flags: Readonly<Record<FeatureFlag, boolean>>,
  os: string,
): boolean {
  return (
    (rule.flag === null || flags[rule.flag]) &&
    (rule.platforms === null ||
      (rule.platforms as readonly string[]).includes(os))
  )
}

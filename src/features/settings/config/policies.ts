/**
 * The published policy links Privacy and Data shows, each once its page
 * exists and the `publishedPolicies` flag is on.
 */

import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import {
  DATA_POLICY_URL,
  FEATURE_FLAGS,
  PRIVACY_POLICY_URL,
} from '@/src/shared/config/constants'

export interface PolicyLink {
  label: string
  url: string
}

export function publishedPolicies(): PolicyLink[] {
  if (!FEATURE_FLAGS.publishedPolicies) return []
  return (
    [
      [settingsCopy.privacyPolicy, PRIVACY_POLICY_URL],
      [settingsCopy.dataPolicy, DATA_POLICY_URL],
    ] as const
  ).flatMap(([label, url]) => (url ? [{ label, url }] : []))
}

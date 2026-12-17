import defaultScenario from '@/src/features/organizations/config/organizations-mock/default.json'
import newMember from '@/src/features/organizations/config/organizations-mock/new-member.json'
import serviceDown from '@/src/features/organizations/config/organizations-mock/service-down.json'

/**
 * Named data sets for the development Organizations mock. Pick one with
 * EXPO_PUBLIC_ORGANIZATIONS_MOCK=<name>. Metro bundles only static imports,
 * so a new file in organizations-mock/ needs a line here.
 */
export const ORGANIZATIONS_MOCK_SCENARIOS: Record<string, unknown> = {
  default: defaultScenario,
  'new-member': newMember,
  'service-down': serviceDown,
}

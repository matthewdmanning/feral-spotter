/**
 * features/auth/lib/firstRunRoute.ts
 * Where a signed-in account goes next in the first-run chain: its name when
 * the account profile name is missing or blank, then the consent steps
 * (shared/consent/consentFlow.ts), then Home. Lives above auth because the
 * name is part of the signed-in user; the consent order stays in consentFlow.
 */

import type { AuthUser } from '@/src/features/auth/lib/IAuthProvider'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { nextConsentRoute } from '@/src/shared/consent/consentFlow'

export const ACCOUNT_NAME_ROUTE = '/account-name'

/** True for a signed-in account with no usable account profile name. */
export function isNameless(user: AuthUser | null): boolean {
  return user !== null && !user.displayName?.trim()
}

/**
 * The next step for the signed-in account: the name step first, so a
 * nameless account is never left without one (it could not join an
 * organization). `user` defaults to the auth store's; a caller that has just
 * signed in passes the provider's, which the store may not yet reflect.
 */
export function nextFirstRunRoute(
  user: AuthUser | null = useAuthStore.getState().user,
) {
  return isNameless(user) ? ACCOUNT_NAME_ROUTE : nextConsentRoute()
}

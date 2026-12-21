/**
 * features/settings/hooks/useAccountSignIn.ts
 * The Account page's Sign-in card: the password-reset and provider-switch
 * flows, and what the card shows for the account's sign-in method.
 */

import { usePasswordReset } from '@/src/features/auth/hooks/usePasswordReset'
import { useProviderSwitch } from '@/src/features/auth/hooks/useProviderSwitch'
import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'

export function useAccountSignIn() {
  const passwordReset = usePasswordReset()
  const providerSwitch = useProviderSwitch()

  return {
    passwordReset,
    providerSwitch,
    /** Shown only for an account that has a sign-in method. */
    showCard: !!passwordReset.method,
    /** The provider-switch button's label. */
    switchLabel: providerSwitch.canFinish
      ? settingsCopy.finishSwitch
      : settingsCopy.switchToEmail,
  }
}

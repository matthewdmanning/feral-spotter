import { useChangeEmail } from '@/src/features/auth/hooks/useChangeEmail'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { saveEmailOptIn } from '@/src/features/permissions/hooks/saveEmailOptIn'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'

/**
 * The Communications card: the account address and the Email Updates
 * opt-in. With an address, Subscribe and Unsubscribe apply at once.
 * Without one, the inline field must hold a valid address before either
 * action proceeds; Subscribe then sends the verification link and records
 * the opt-in, which EmailSubscriptionRuntime syncs once the address lands.
 */
export function useCommunications() {
  const accountEmail = useAuthStore((s) => s.user?.email ?? null)
  const subscribed = useConsentStore((s) => s.emailOptIn === true)
  const emailField = useChangeEmail()
  /** Without an address: whether the field also offers Subscribe. */
  const offerSubscribe = FEATURE_FLAGS.emailUpdates && !subscribed

  const subscribe = async () => {
    if (accountEmail) {
      saveEmailOptIn(true)
      return
    }
    if (await emailField.submit()) saveEmailOptIn(true)
  }

  /** Revoke the opt-in; the backend takes the address off the list. */
  const unsubscribe = () => saveEmailOptIn(false)

  const addEmail = async () => {
    await emailField.submit()
  }

  /** The keyboard's Done runs the card's primary action. */
  const submitField = offerSubscribe ? subscribe : addEmail

  return {
    accountEmail,
    subscribed,
    emailField,
    offerSubscribe,
    subscribe,
    unsubscribe,
    addEmail,
    submitField,
  }
}

import { useState } from 'react'
import { useChangeEmail } from '@/src/features/auth/hooks/useChangeEmail'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { saveEmailOptIn } from '@/src/features/permissions/hooks/saveEmailOptIn'
import { FEATURE_FLAGS } from '@/src/shared/config/constants'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'

type FieldAction = 'add' | 'subscribe'

/**
 * The Communications card: the account address and the Email Updates
 * opt-in. With an address, Subscribe and Unsubscribe apply at once.
 * Without one, the inline field must hold a valid address before its action
 * proceeds. While Email Updates are offered that action is Subscribe: it
 * sends the verification link and records the opt-in, which
 * EmailSubscriptionRuntime syncs once the address lands. Otherwise it is
 * Add Email, which only sends the link.
 */
export function useCommunications() {
  const accountEmail = useAuthStore((s) => s.user?.email ?? null)
  const subscribed = useConsentStore((s) => s.emailOptIn === true)
  const emailField = useChangeEmail()
  const [pending, setPending] = useState<FieldAction | null>(null)
  const offerUpdates = FEATURE_FLAGS.emailUpdates
  /** Without an address: the field's one action. */
  const fieldAction: FieldAction =
    offerUpdates && !subscribed ? 'subscribe' : 'add'

  const subscribe = () => saveEmailOptIn(true)
  /** Revoke the opt-in; the backend takes the address off the list. */
  const unsubscribe = () => saveEmailOptIn(false)

  /** Run the field's action; the keyboard's Done runs it too. */
  const submitField = async () => {
    if (pending) return
    const action = fieldAction
    setPending(action)
    try {
      const sent = await emailField.submit()
      // The choice is recorded at once; its sync finishes on its own.
      if (sent && action === 'subscribe') void saveEmailOptIn(true)
    } finally {
      setPending(null)
    }
  }

  return {
    accountEmail,
    offerUpdates,
    subscribed,
    emailField,
    fieldAction,
    /** The field action in flight, so only its button shows progress. */
    pending,
    subscribe,
    unsubscribe,
    submitField,
  }
}

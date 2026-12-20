/**
 * features/settings/hooks/useCommunications.ts
 * The Account page's Communications card state and actions.
 */

import { useRef, useState } from 'react'
import { useChangeEmail } from '@/src/features/auth/hooks/useChangeEmail'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { saveEmailOptIn } from '@/src/features/permissions/hooks/saveEmailOptIn'
import { settingsCopy } from '@/src/features/settings/copy/settingsCopy'
import { authCopy } from '@/src/shared/config/text'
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
  // A ref, not `pending`: two taps before a re-render must send one link.
  const submitting = useRef(false)
  const offerUpdates = FEATURE_FLAGS.emailUpdates
  /** Without an address: the field's one action. */
  const fieldAction: FieldAction =
    offerUpdates && !subscribed ? 'subscribe' : 'add'

  const subscribe = () => saveEmailOptIn(true)
  /** Revoke the opt-in; the backend takes the address off the list. */
  const unsubscribe = () => saveEmailOptIn(false)

  /** Run the field's action; the keyboard's Done runs it too. */
  const submitField = async () => {
    if (submitting.current) return
    submitting.current = true
    const action = fieldAction
    setPending(action)
    try {
      const sent = await emailField.submit()
      // The choice is recorded at once; its sync finishes on its own.
      if (sent && action === 'subscribe') void saveEmailOptIn(true)
    } finally {
      submitting.current = false
      setPending(null)
    }
  }

  return {
    accountEmail,
    offerUpdates,
    subscribed,
    emailField,
    fieldAction,
    /** The field's button label. */
    fieldLabel:
      fieldAction === 'subscribe' ? settingsCopy.subscribe : authCopy.addEmail,
    /** The field action in flight, so only its button shows progress. */
    pending,
    subscribe,
    unsubscribe,
    submitField,
  }
}

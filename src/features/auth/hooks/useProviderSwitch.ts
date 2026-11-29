import { useState } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { reportError } from '@/src/shared/analytics/analytics'
import {
  EMAIL_LINK_URL,
  UNLINK_PROVIDER_URL,
} from '@/src/shared/config/constants'
import { authCopy, formatCopy, validationCopy } from '@/src/shared/config/text'
import { showError, showSuccess } from '@/src/shared/hooks/useUIStore'
import { asyncStorage } from '@/src/shared/lib/storage'
import { maskEmail } from '@/src/shared/utils/maskEmail'
import { MIN_PASSWORD_LENGTH } from '@/src/shared/utils/validation'
import { authProvider } from '@/src/features/auth/lib'
import type { FederatedProviderId } from '@/src/features/auth/lib/authProviders'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { isSignInCancelled } from '@/src/features/auth/lib/reauthErrors'
import { unlinkProviderOnServer } from '@/src/features/auth/lib/unlinkProvider'

const PROVIDER_NAMES: Record<FederatedProviderId, string> = {
  google: authCopy.providerNameGoogle,
  apple: authCopy.providerNameApple,
  facebook: authCopy.providerNameFacebook,
}

interface PendingSwitchState {
  /** The provider each account is switching away from, once its email method is in place or on its way. */
  providerByUid: Record<string, FederatedProviderId>
  begin: (uid: string, provider: FederatedProviderId) => void
  end: (uid: string) => void
}

/**
 * Switches that were started and not finished, per account. Persisted so a
 * relaunch (the sign-in link opens the app) resumes at "Finish Switch".
 */
export const usePendingSwitchStore = create<PendingSwitchState>()(
  persist(
    (set) => ({
      providerByUid: {},
      begin: (uid, provider) =>
        set((s) => ({
          providerByUid: { ...s.providerByUid, [uid]: provider },
        })),
      end: (uid) =>
        set((s) => {
          const { [uid]: _gone, ...rest } = s.providerByUid
          return { providerByUid: rest }
        }),
    }),
    {
      name: 'provider-switch-pending',
      storage: createJSONStorage(() => asyncStorage),
    },
  ),
)

/** Which dialog is open: the explanation, the password form, or the finish confirm. */
export type ProviderSwitchStep = 'idle' | 'choose' | 'password' | 'finish'

const errorCode = (err: unknown): string =>
  err instanceof Error ? err.message : ''

/**
 * Settings' provider switch (#400): a Google, Apple or Facebook account adds
 * an email method (a sign-in link or a password) and only then has the server
 * unlink the provider. The account never loses its last method; the server
 * enforces that too. See docs/agents/ui-ux/decision-records/sign-in-method.md.
 */
export function useProviderSwitch() {
  const user = useAuthStore((s) => s.user)
  const uid = user?.uid ?? null
  const method = user ? authProvider.signInMethod() : null
  const methods = user ? authProvider.signInMethods() : []
  const storedProvider = usePendingSwitchStore((s) =>
    uid ? s.providerByUid[uid] : undefined,
  )
  // A leftover entry whose provider is already gone is not a pending switch.
  const pending =
    storedProvider && methods.includes(storedProvider)
      ? storedProvider
      : undefined
  const provider: FederatedProviderId | null =
    pending ?? (method && method !== 'password' ? method : null)
  const available = Boolean(UNLINK_PROVIDER_URL) && provider !== null
  const canFinish =
    available && Boolean(pending) && methods.includes('password')

  const [ownerUid, setOwnerUid] = useState<string | null>(null)
  const [openStep, setOpenStep] = useState<ProviderSwitchStep>('idle')
  const [dismissedUid, setDismissedUid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')

  const ownStep = ownerUid === uid ? openStep : 'idle'
  const step: ProviderSwitchStep =
    ownStep !== 'idle'
      ? ownStep
      : canFinish && dismissedUid !== uid
        ? 'finish'
        : 'idle'

  const goTo = (next: ProviderSwitchStep) => {
    setOwnerUid(uid)
    setOpenStep(next)
  }

  const reset = () => {
    setOpenStep('idle')
    setPassword('')
    setConfirm('')
    setDismissedUid(uid)
  }

  const open = () => {
    if (!user || !available || busy) return
    if (!user.email) {
      showError(authCopy.switchNoEmailTitle, authCopy.switchNoEmailMessage)
      return
    }
    if (!authProvider.emailVerified()) {
      showError(
        authCopy.switchUnverifiedTitle,
        authCopy.switchUnverifiedMessage,
      )
      return
    }
    setDismissedUid(null)
    goTo(canFinish ? 'finish' : 'choose')
  }

  /** Cancel or Back: changes nothing already done. Not available while busy. */
  const close = () => {
    if (!busy) reset()
  }

  const choosePassword = () => goTo('password')

  /** A failure after the email method was added closes the dialog and says so. */
  const fail = (err: unknown, opts: { added: boolean; stay?: boolean }) => {
    const code = errorCode(err)
    const name = provider ? PROVIDER_NAMES[provider] : ''
    if (isSignInCancelled(err)) {
      if (opts.added) {
        reset()
        showError(authCopy.switchFailedTitle, authCopy.switchAddedKeptMessage)
      }
      return
    }
    reportError('[settings] provider switch failed:', err)
    let title: string = authCopy.switchFailedTitle
    let message: string = authCopy.retryMessage
    if (code === 'no-fallback') {
      message = formatCopy(authCopy.switchNoFallbackMessage, { provider: name })
    } else if (code === 'email-not-verified' || code === 'EMAIL_NOT_VERIFIED') {
      title = authCopy.switchUnverifiedTitle
      message = authCopy.switchUnverifiedMessage
    } else if (code === 'NO_EMAIL') {
      title = authCopy.switchNoEmailTitle
      message = authCopy.switchNoEmailMessage
    } else if (code === 'UNLINK_REFUSED') {
      message = formatCopy(authCopy.switchRefusedMessage, { provider: name })
    } else if (code === 'UNLINK_UNCONFIRMED') {
      message = authCopy.switchUnconfirmedMessage
      authProvider
        .refreshUser()
        .catch((e) => reportError('[settings] refresh failed:', e))
    } else if (code === 'EMAIL_LINK_NOT_CONFIGURED') {
      message = authCopy.switchLinkNotConfiguredMessage
    }
    if (opts.added) {
      message = `${message} ${authCopy.switchAddedKeptMessage}`
    }
    if (opts.added || !opts.stay) reset()
    showError(title, message)
  }

  /** Step 6: the server unlinks. A stale sign-in is renewed once, then retried. */
  const unlink = async (target: FederatedProviderId) => {
    try {
      await unlinkProviderOnServer(target)
    } catch (err) {
      if (errorCode(err) !== 'requires-recent-login') throw err
      await authProvider.reauthenticate()
      await unlinkProviderOnServer(target)
    }
    if (uid) usePendingSwitchStore.getState().end(uid)
    reset()
    await authProvider.refreshUser().catch((e) => {
      reportError('[settings] refresh after switch failed:', e)
    })
    showSuccess(
      authCopy.switchDoneTitle,
      formatCopy(authCopy.switchDoneMessageTemplate, {
        provider: PROVIDER_NAMES[target],
      }),
    )
  }

  const run = async (
    work: (state: { added: () => void }) => Promise<void>,
    opts: { stay: boolean },
  ) => {
    if (busy || !provider || !uid) return
    setBusy(true)
    let added = false
    try {
      await work({ added: () => (added = true) })
    } catch (err) {
      fail(err, { added, stay: opts.stay })
    } finally {
      setBusy(false)
    }
  }

  /** Password path: validate, re-authenticate, add the password, disconnect. */
  const submitPassword = () => {
    if (password.length < MIN_PASSWORD_LENGTH) {
      showError(
        validationCopy.weakPasswordTitle,
        formatCopy(validationCopy.minimumPasswordLengthMessage, {
          minimumLength: MIN_PASSWORD_LENGTH,
        }),
      )
      return Promise.resolve()
    }
    if (password !== confirm) {
      showError(
        validationCopy.passwordsDoNotMatchTitle,
        validationCopy.passwordsDoNotMatchMessage,
      )
      return Promise.resolve()
    }
    return run(
      async ({ added }) => {
        await authProvider.reauthenticate()
        await authProvider.linkPassword(password)
        added()
        if (uid && provider)
          usePendingSwitchStore.getState().begin(uid, provider)
        if (provider) await unlink(provider)
      },
      { stay: true },
    )
  }

  /** Link path: re-authenticate, mail the sign-in link, wait for it to return. */
  const sendLink = () =>
    run(
      async () => {
        await authProvider.reauthenticate()
        await authProvider.sendSignInLink(user?.email ?? '')
        if (uid && provider)
          usePendingSwitchStore.getState().begin(uid, provider)
        reset()
        setDismissedUid(null)
        showSuccess(
          authCopy.checkYourEmailTitle,
          formatCopy(authCopy.switchLinkSentMessageTemplate, {
            email: maskEmail(user?.email ?? ''),
          }),
        )
      },
      { stay: true },
    )

  /** The email method is in place; disconnect the provider. */
  const finish = () =>
    run(
      async () => {
        if (pending) await unlink(pending)
      },
      { stay: false },
    )

  return {
    provider,
    available,
    canFinish,
    step,
    busy,
    email: user?.email ?? null,
    password,
    setPassword,
    confirm,
    setConfirm,
    linkAvailable: Boolean(EMAIL_LINK_URL),
    open,
    close,
    choosePassword,
    submitPassword,
    sendLink,
    finish,
  }
}

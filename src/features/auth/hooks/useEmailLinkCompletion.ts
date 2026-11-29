/**
 * hooks/useEmailLinkCompletion.ts
 * Completes the email sign-in link the OS opened the app with (#400), and
 * says what the screen should show. The sign-in state at the start decides
 * the way on: a signed-in account only gains the email method, so it returns
 * to Settings, where the provider switch resumes. A signed-out user signs in,
 * then follows the same path as Sign-in: consent records, then the consent
 * chain. A new account first gives the name Registration asks for.
 */

import { reportError } from '@/src/shared/analytics/analytics'
import { authProvider } from '@/src/features/auth/lib'
import { syncAccountConsent } from '@/src/features/auth/lib/accountConsent'
import { useAuth } from '@/src/features/auth/lib/useAuth'
import { authCopy, commonCopy, validationCopy } from '@/src/shared/config/text'
import { nextConsentRoute } from '@/src/shared/consent/consentFlow'
import {
  hasAcceptedConsent,
  useConsentHydrated,
} from '@/src/shared/consent/useConsentStore'
import { showAlert, showError } from '@/src/shared/hooks/useUIStore'
import { startOver } from '@/src/shared/lib/navigation'
import { router } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'

export type EmailLinkPhase =
  | 'completing'
  | 'needsEmail'
  | 'mismatch'
  | 'invalid'
  | 'failed'
  | 'name'
  /** The device has not accepted the disclosure: the screen leaves for Home. */
  | 'consentFirst'

const LOOKS_LIKE_EMAIL = /^\S+@\S+\.\S+$/

const errorText = (err: unknown) => (err instanceof Error ? err.message : '')
const errorCode = (err: unknown) => (err as { code?: string } | null)?.code

export function useEmailLinkCompletion(link: string | undefined) {
  const { isReady, user } = useAuth()
  const consentHydrated = useConsentHydrated()
  const [phase, setPhase] = useState<EmailLinkPhase>('completing')
  const [busy, setBusy] = useState(false)
  // A ref, not `busy`: two taps in one frame both see busy === false.
  const running = useRef(false)
  const started = useRef(false)
  // Whether an account was signed in when the link opened. Completing the
  // link signs a signed-out user in, so this cannot be read from `user` later.
  const [wasSignedIn, setWasSignedIn] = useState<boolean | null>(null)
  const signedInAtStart = wasSignedIn ?? user !== null

  // The first-run chain asks for consent before any account exists
  // (first-run-flow-order), so a link must not skip it. The device's consent
  // is unknown until the store has read its saved state.
  const consentMissing = isReady && consentHydrated && !hasAcceptedConsent()
  const notALink = !link || !authProvider.isSignInLink(link)

  const continueAfterSignIn = useCallback(async () => {
    // Scope consent choices to this account and restore its saved ones first,
    // so a returning user is not asked again (ADR-0009).
    const uid = authProvider.getCurrentUser()?.uid
    await syncAccountConsent(uid ?? null)
    if (authProvider.getCurrentUser()?.uid !== uid) return
    startOver(nextConsentRoute())
  }, [])

  // One attempt. The first one starts on the "completing" screen, so it sets
  // no state before its first await.
  const attempt = useCallback(
    async (signedIn: boolean, email?: string) => {
      if (!link || running.current) return
      running.current = true
      try {
        const { isNewUser } = await authProvider.completeSignInLink(link, email)
        setWasSignedIn(signedIn)
        if (signedIn) {
          router.replace('/(home-tabs)/settings')
        } else if (isNewUser) {
          setPhase('name')
        } else {
          await continueAfterSignIn()
        }
      } catch (err) {
        setWasSignedIn(signedIn)
        const message = errorText(err)
        if (message === 'LINK_EMAIL_UNKNOWN') setPhase('needsEmail')
        else if (
          message === 'LINK_EMAIL_MISMATCH' ||
          // Firebase's answer when the typed address is not the link's.
          errorCode(err) === 'auth/invalid-email'
        ) {
          setPhase('mismatch')
        } else if (errorCode(err) === 'auth/network-request-failed') {
          setPhase('failed')
        } else {
          reportError('[email-link] complete failed:', err)
          setPhase('invalid')
        }
      } finally {
        running.current = false
        setBusy(false)
      }
    },
    [link, continueAfterSignIn],
  )

  /** A retry or a typed address: back to "completing" while it runs. */
  const complete = (signedIn: boolean, email?: string) => {
    if (running.current) return
    setBusy(true)
    setPhase('completing')
    void attempt(signedIn, email)
  }

  useEffect(() => {
    // Auth state is indeterminate until the provider has reported once, and
    // the device's consent is unknown until the store has read its saved state.
    if (started.current || !isReady || !consentHydrated) return
    started.current = true
    if (consentMissing) {
      showAlert(
        authCopy.emailLinkFinishSetupTitle,
        authCopy.emailLinkFinishSetupMessage,
      )
      return
    }
    if (notALink) return
    // Deferred: the attempt sets state once it settles, not during the effect.
    const signedIn = user !== null
    queueMicrotask(() => void attempt(signedIn))
  }, [isReady, consentHydrated, consentMissing, notALink, user, attempt])

  /** Completes the link with the address typed on this device. */
  const submitEmail = (email: string) => {
    const address = email.trim()
    if (!LOOKS_LIKE_EMAIL.test(address)) {
      showError(commonCopy.error, authCopy.validEmailMessage)
      return
    }
    complete(signedInAtStart, address)
  }

  /** A new account's name, as Registration asks for it. */
  const submitName = async (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) {
      showAlert(
        validationCopy.missingNameTitle,
        validationCopy.missingNameMessage,
      )
      return
    }
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      await authProvider.setDisplayName(trimmed)
      await continueAfterSignIn()
    } catch (err) {
      reportError('[email-link] save name failed:', err)
      showError(authCopy.emailLinkNameFailedTitle, authCopy.retryMessage)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  const retry = () => complete(signedInAtStart)
  const tryAnotherAddress = () => setPhase('needsEmail')
  const leave = () => {
    if (signedInAtStart) router.replace('/(home-tabs)/settings')
    else startOver('/sign-in')
  }

  return {
    phase: consentMissing
      ? ('consentFirst' as const)
      : notALink
        ? ('invalid' as const)
        : phase,
    busy,
    wasSignedIn: signedInAtStart,
    submitEmail,
    submitName,
    retry,
    tryAnotherAddress,
    leave,
  }
}

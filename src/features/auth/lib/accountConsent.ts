/**
 * Scope choices to the signed-in account, refresh them from the server each
 * session, and send queued proof (ADR-0009).
 *
 * Every request has a deadline, and failures retry with bounded backoff
 * while the same account stays active, so a stalled or failed request never
 * leaves choices unsent or a cached grant unverified until some unrelated
 * event. Analytics waits for the refresh (analyticsAcceptedFor).
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { authProvider } from '@/src/features/auth/lib'
import { CONSENT_RECORDS_URL } from '@/src/shared/config/constants'
import { bearerJsonHeaders } from '@/src/shared/lib/callable'
import { withDeadline } from '@/src/shared/lib/deadline'
import {
  useConsentStore,
  type ConsentChoices,
} from '@/src/shared/consent/useConsentStore'
import { useTutorialStore } from '@/src/shared/hooks/useTutorialStore'

/** Deadline for one request, token lookup included. */
export const REQUEST_TIMEOUT_MS = 10_000
/**
 * How long sign-in waits for restored choices before asking instead. As long
 * as the request itself may take, so a cold-started function is not asked
 * over (#599). A failed request ends the wait at once.
 */
export const RESTORE_TIMEOUT_MS = REQUEST_TIMEOUT_MS
/** Waits between retries of a failed refresh or send; the last repeats. */
export const RETRY_DELAYS_MS = [2_000, 10_000, 30_000, 120_000, 600_000]

const APP_VERSION = Constants.expoConfig?.version ?? 'unknown'

function isCurrentAccount(uid: string): boolean {
  return (
    authProvider.getCurrentUser()?.uid === uid &&
    useConsentStore.getState().activeUid === uid
  )
}

class RequestTimeoutError extends Error {}

/**
 * One request for `uid`, abandoned (undefined) if the account changes, and
 * rejected past REQUEST_TIMEOUT_MS.
 */
async function request(
  uid: string,
  url: string,
  init: RequestInit,
): Promise<Response | undefined> {
  if (!isCurrentAccount(uid)) return
  return withDeadline(
    REQUEST_TIMEOUT_MS,
    () => new RequestTimeoutError('Consent records request timed out'),
    async (signal) => {
      const token = await authProvider.getToken()
      if (!isCurrentAccount(uid)) return undefined
      return fetch(url, {
        ...init,
        signal,
        headers: bearerJsonHeaders(token),
      })
    },
  )
}

// ─── Retry with backoff ──────────────────────────────────────────────────────

type Work = 'send' | 'refresh'
const retries = new Map<
  string,
  { attempt: number; timer: ReturnType<typeof setTimeout> }
>()

function retryLater(uid: string, work: Work, run: () => void): void {
  const key = `${work}:${uid}`
  const previous = retries.get(key)
  if (previous) clearTimeout(previous.timer)
  const attempt = previous ? previous.attempt + 1 : 0
  const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]
  const timer = setTimeout(() => {
    if (isCurrentAccount(uid)) run()
    else retries.delete(key)
  }, delay)
  retries.set(key, { attempt, timer })
}

function succeeded(uid: string, work: Work): void {
  const key = `${work}:${uid}`
  const previous = retries.get(key)
  if (previous) clearTimeout(previous.timer)
  retries.delete(key)
}

/** Test seam: cancel every scheduled retry. */
export function cancelConsentRetries(): void {
  for (const { timer } of retries.values()) clearTimeout(timer)
  retries.clear()
}

// ─── Send ────────────────────────────────────────────────────────────────────

const flushing = new Map<string, Promise<void>>()

/**
 * Send queued choices in order within the account. A failure stops the
 * queue and schedules a retry; it never rejects.
 */
export function flushConsentRecords(uid: string): Promise<void> {
  const existing = flushing.get(uid)
  if (existing) return existing
  const work = sendPending(uid)
    .then(() => succeeded(uid, 'send'))
    .catch((error) => {
      console.warn('[accountConsent] send', error)
      captureHandledError('[accountConsent] send')
      retryLater(uid, 'send', () => void flushConsentRecords(uid))
    })
    .finally(() => flushing.delete(uid))
  flushing.set(uid, work)
  return work
}

async function sendPending(uid: string): Promise<void> {
  const url = CONSENT_RECORDS_URL
  if (!url) return
  while (isCurrentAccount(uid)) {
    const { pendingRecords, devicePermissionRecords } =
      useConsentStore.getState()
    const choice = pendingRecords.at(0)
    const observation = devicePermissionRecords[uid]?.at(0)
    const next = choice ?? observation
    if (!next) return sendTutorialStatus(uid, url)
    const response = await request(uid, url, {
      method: 'POST',
      body: JSON.stringify({
        ...next,
        platform: Platform.OS,
        appVersion: APP_VERSION,
      }),
    })
    if (!response || !isCurrentAccount(uid)) return
    const state = useConsentStore.getState()
    if (response.status === 410) {
      useConsentStore.setState((current) => ({
        pendingRecords: [],
        devicePermissionRecords: {
          ...current.devicePermissionRecords,
          [uid]: [],
        },
      }))
      return
    }
    if (!response.ok && response.status !== 400) {
      throw new Error(`Consent records responded ${response.status}`)
    }
    if (response.ok) {
      const body = (await response.json().catch(() => null)) as {
        revision?: unknown
      } | null
      if (typeof body?.revision === 'number') {
        state.noteServerRevision(uid, body.revision)
      }
    }
    if (choice) state.acknowledgeRecord(choice)
    else if (observation) state.acknowledgeDevicePermission(uid, observation)
  }
}

/**
 * The account's Tutorial status (#600), after the consent records. A 400 is a
 * function deployed without it: the status stays owed for a later session,
 * with no retry loop.
 */
async function sendTutorialStatus(uid: string, url: string): Promise<void> {
  while (isCurrentAccount(uid)) {
    const { annotation_tutorial_status: status, owed_to } =
      useTutorialStore.getState()
    if (owed_to !== uid || status === 'unseen') return
    const response = await request(uid, url, {
      method: 'POST',
      body: JSON.stringify({ tutorialStatus: status }),
    })
    if (!response || response.status === 400) return
    if (!response.ok && response.status !== 410) {
      throw new Error(`Consent records responded ${response.status}`)
    }
    useTutorialStore.getState().acknowledgeTutorialStatus(uid, status)
    if (response.status === 410) return
  }
}

// ─── Refresh ─────────────────────────────────────────────────────────────────

const refreshing = new Map<string, Promise<void>>()

/**
 * Read the account's current choices and apply them over the cache, so a
 * revocation made elsewhere lands here. Shared per account; a failure
 * schedules a retry and never rejects.
 */
export function refreshConsentChoices(uid: string): Promise<void> {
  const url = CONSENT_RECORDS_URL
  if (!url) return Promise.resolve()
  const existing = refreshing.get(uid)
  if (existing) return existing
  const work = (async () => {
    const response = await request(uid, url, { method: 'GET' })
    if (!response) return
    if (response.status === 410) return
    if (!response.ok) {
      throw new Error(`Consent records responded ${response.status}`)
    }
    const choices = (await response.json()) as ConsentChoices & {
      tutorialStatus?: unknown
    }
    if (isCurrentAccount(uid)) {
      useConsentStore.getState().restoreChoices(uid, choices)
      const { tutorialStatus } = choices
      if (tutorialStatus === 'skipped' || tutorialStatus === 'completed') {
        useTutorialStore
          .getState()
          .restoreAnnotationTutorialStatus(tutorialStatus)
      }
    }
  })()
    .then(() => succeeded(uid, 'refresh'))
    .catch((error) => {
      console.warn('[accountConsent] refresh', error)
      captureHandledError('[accountConsent] refresh')
      retryLater(uid, 'refresh', () => void refreshConsentChoices(uid))
    })
    .finally(() => refreshing.delete(uid))
  refreshing.set(uid, work)
  return work
}

/**
 * Scope this session to `uid`, refresh its choices and send its queue.
 * Waits at most RESTORE_TIMEOUT_MS for the refresh so sign-in can route on
 * restored answers; a slower refresh still lands when it finishes.
 */
export async function syncAccountConsent(uid: string | null): Promise<void> {
  if ((authProvider.getCurrentUser()?.uid ?? null) !== uid) return
  useConsentStore.getState().bindChoicesTo(uid)
  if (uid === null || !CONSENT_RECORDS_URL) return

  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    refreshConsentChoices(uid),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, RESTORE_TIMEOUT_MS)
    }),
  ])
  clearTimeout(timer)
  if (isCurrentAccount(uid)) void flushConsentRecords(uid)
}

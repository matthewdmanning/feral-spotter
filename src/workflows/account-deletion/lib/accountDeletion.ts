/**
 * workflows/account-deletion/lib/accountDeletion.ts
 * Account deletion (#433): the server erases the account, then this device
 * forgets it. A workflow because the device half spans every feature that
 * keeps account data.
 *
 * Kept on the device: photos in the media library ("Keep on Device").
 * They belong to the user, not the app.
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import { Directory, Paths } from 'expo-file-system'
import { authProvider } from '@/src/features/auth/lib'
import { useTutorialStore } from '@/src/shared/hooks/useTutorialStore'
import {
  SUBMITTED_QUEUE_KEY,
  hydrateSubmittedQueue,
  useSubmittedQueueStore,
} from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { discardDraft } from '@/src/features/draft-submission/lib/draft'
import { purgeSubmittedQueueOf } from '@/src/features/draft-submission/lib/submittedQueue'
import { useOrganizationDirectoryStore } from '@/src/features/organizations/hooks/useOrganizationDirectory'
import { useOrganizationSharingStore } from '@/src/features/organizations/hooks/useOrganizationSharingStore'
import { useMembershipOrderStore } from '@/src/features/organizations/membership/hooks/useMembershipOrderStore'
import { useSettingsStore } from '@/src/features/settings/hooks/useSettingsStore'
import { forgetPostHogDevice } from '@/src/shared/analytics/posthogClient'
import { DELETE_ACCOUNT_URL } from '@/src/shared/config/constants'
import { useConsentStore } from '@/src/shared/consent/useConsentStore'
import { useDevicePreferencesStore } from '@/src/shared/hooks/useDevicePreferencesStore'
import { postCallable, type CallableAnswer } from '@/src/shared/lib/callable'
import { mmkvInstance } from '@/src/shared/lib/storage'
import {
  getPendingDeletion,
  setPendingDeletion,
  type PendingDeletion,
} from '@/src/shared/lib/pendingDeletion'
import {
  clearStorageExcept,
  type SubmissionCacheFile,
} from '@/src/shared/lib/submissionCache'

/** The server needs a sign-in from the last few minutes. */
export class RecentSignInRequiredError extends Error {
  constructor() {
    super('requires-recent-login')
  }
}

/** The server answered and refused: the account still exists. */
export class DeletionRefusedError extends Error {}

/**
 * No usable answer (network failure, lost or garbled response): the server
 * may have deleted the account. Reconcile before acting on it.
 */
export class AmbiguousDeletionError extends Error {}

/**
 * What a deletion callable answers. `deleteUserData` (#537) adds the
 * account's new analytics epoch; the other callables do not.
 */
export interface DeletionCallableResult {
  deleted: true
  analyticsEpoch?: unknown
}

/** Delete the account on the server (#433). */
export async function deleteAccountOnServer(
  uid: string,
  deleteSightings: boolean,
): Promise<void> {
  const url = DELETE_ACCOUNT_URL
  if (!url) throw new Error('DELETE_ACCOUNT_URL is not set')
  await callDeletionCallable(url, uid, { deleteSightings }, 'Delete account')
}

/** What the deletion callables return in `result`. */
interface DeletionAnswer {
  deleted?: boolean
  analyticsEpoch?: unknown
}

/**
 * Call a deletion callable (`deleteAccount`, `deleteSightings`) over its
 * HTTPS protocol, for `uid`. The token is refreshed so it carries the
 * sign-in time of the re-authentication just done. Resolves with the
 * callable's result once the server answers `deleted`.
 */
export async function callDeletionCallable(
  url: string,
  uid: string,
  data: object,
  label: string,
): Promise<DeletionCallableResult> {
  if (authProvider.getCurrentUser()?.uid !== uid)
    throw new Error('ACCOUNT_CHANGED')
  const token = await authProvider.getToken(true)
  if (authProvider.getCurrentUser()?.uid !== uid)
    throw new Error('ACCOUNT_CHANGED')
  let answer: CallableAnswer<DeletionAnswer>
  try {
    answer = await postCallable<DeletionAnswer>(url, token, data)
  } catch (error) {
    throw new AmbiguousDeletionError(String(error))
  }
  const { response, body } = answer
  if (response.ok && body?.result?.deleted) {
    return { deleted: true, analyticsEpoch: body.result.analyticsEpoch }
  }
  if (body?.error?.message === 'requires-recent-login') {
    throw new RecentSignInRequiredError()
  }
  // A callable error body is the server's own refusal; anything else is not.
  if (body?.error) {
    throw new DeletionRefusedError(`${label} refused: ${response.status}`)
  }
  throw new AmbiguousDeletionError(`${label} responded ${response.status}`)
}

/** After an ambiguous answer: did the server delete the account? */
export async function reconcileDeletion(
  uid: string,
): Promise<'deleted' | 'exists' | 'unknown'> {
  const current = authProvider.getCurrentUser()
  if (current && current.uid !== uid) return 'unknown'
  const exists = await authProvider.accountExists()
  if (exists === true) return 'exists'
  if (exists === false) return 'deleted'
  return 'unknown'
}

interface ResettableStore {
  getInitialState: () => object
  setState: (state: never, replace: true) => void
}

const reset = (store: ResettableStore) => () =>
  store.setState(store.getInitialState() as never, true)

/** Stores holding account or device choices, back to a first launch. */
const ACCOUNT_STORES: ResettableStore[] = [
  useConsentStore,
  useSettingsStore,
  useTutorialStore,
  useOrganizationSharingStore,
  useMembershipOrderStore,
  useOrganizationDirectoryStore,
]

function deleteCacheFiles(): void {
  for (const entry of new Directory(Paths.cache).list()) {
    try {
      entry.delete()
    } catch (error) {
      console.warn('[accountDeletion] cache entry', entry.uri, error)
      captureHandledError('[accountDeletion] cache entry')
    }
  }
}

/**
 * Everything saved on the device, except the upload queue, which may hold
 * another account's unsent Sightings, and those Sightings' history rows. The
 * erased account's entries are removed by purgeSubmittedQueueOf; its rows
 * never stay. An unreadable queue keeps every other account's rows, and fails
 * the step so a retry trims them.
 */
async function clearSavedState(uid?: string): Promise<void> {
  if (uid === undefined) {
    await clearStorageExcept([], () => false)
    return
  }
  const ofOtherAccount = (row: SubmissionCacheFile) =>
    row.user_id !== undefined && row.user_id !== uid
  try {
    await hydrateSubmittedQueue()
  } catch (error) {
    await clearStorageExcept([SUBMITTED_QUEUE_KEY], ofOtherAccount)
    throw error
  }
  const queuedRows = new Set(
    useSubmittedQueueStore
      .getState()
      .entries.filter((entry) => entry.uid !== uid)
      .map((entry) => entry.cacheId),
  )
  await clearStorageExcept(
    [SUBMITTED_QUEUE_KEY],
    (row) => queuedRows.has(row.id) && ofOtherAccount(row),
  )
}

/**
 * Forget the deleted account on this device: the draft, its queued
 * Sightings, Sighting history, consent and permission choices, settings,
 * analytics identity, and the app's own camera files. Each step runs even if
 * an earlier one failed. Idempotent; resolves false when any step failed, or
 * the draft could not be discarded because a send was running, so the caller
 * retries.
 */
export async function wipeDeviceData(uid?: string): Promise<boolean> {
  forgetPostHogDevice()
  let complete = true
  const steps: (() => unknown)[] = [
    async () => {
      if (!(await discardDraft())) complete = false
    },
    async () => {
      await purgeSubmittedQueueOf(uid)
    },
    ...ACCOUNT_STORES.map(reset),
    () => mmkvInstance.clearAll(),
    () => useDevicePreferencesStore.getState().resetToDefaults(),
    // History rows, the current-draft pointer and every store's saved state.
    () => clearSavedState(uid),
    () => deleteCacheFiles(),
  ]
  for (const step of steps) {
    try {
      await step()
    } catch (error) {
      complete = false
      console.warn('[accountDeletion] wipe step', error)
      captureHandledError('[accountDeletion] wipe step')
    }
  }
  return complete
}

/**
 * The server deleted the account: forget it here and sign out. The marker
 * stays until the wipe fully succeeds, so a failed wipe is retried
 * (AccountDeletionRuntime). Resolves whether the wipe finished.
 */
export async function completeAccountDeletion(
  pending: PendingDeletion,
): Promise<boolean> {
  setPendingDeletion({ ...pending, phase: 'deleted' })
  const wiped = await wipeDeviceData(pending.uid)
  await authProvider
    .signOut()
    .catch(() => captureHandledError('[accountDeletion] sign out'))
  if (wiped) setPendingDeletion(null)
  return wiped
}

/**
 * Resume an unfinished deletion (cold start, foreground, retry timer).
 * Resolves 'done' when nothing is left, 'retry' to try again later.
 */
export async function resumePendingDeletion(): Promise<'done' | 'retry'> {
  const pending = getPendingDeletion()
  if (!pending) return 'done'
  if (pending.phase === 'requested') {
    const current = authProvider.getCurrentUser()
    // Another account signed in since: this one cannot be checked from here.
    if (current && current.uid !== pending.uid) {
      setPendingDeletion(null)
      return 'done'
    }
    // Signed out: Firebase signs a deleted account out on its own.
    const outcome = current ? await reconcileDeletion(pending.uid) : 'deleted'
    if (outcome === 'unknown') return 'retry'
    if (outcome === 'exists') {
      setPendingDeletion(null)
      return 'done'
    }
  }
  return (await completeAccountDeletion(pending)) ? 'done' : 'retry'
}

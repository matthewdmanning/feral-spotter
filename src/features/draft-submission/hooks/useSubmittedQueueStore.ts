/**
 * hooks/useSubmittedQueueStore.ts
 * The saved queue of submitted Sightings (#590, ADR-0013). An entry owns its
 * photo files, upload status and everything its metadata.json needs, so the
 * draft can be cleared at once. It leaves the queue when metadata.json has
 * landed, or when the user deletes their data or account.
 */

import { File, Paths } from 'expo-file-system'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { asyncStorage } from '@/src/shared/lib/storage'
import type {
  ObservedCat,
  SubmissionDraft,
} from '@/src/shared/hooks/useSubmissionStore'
import type { SubmissionPhoto } from '@/src/shared/types'
import type { BoundingBox } from '@/src/shared/types/BoundingBox'
import type { SharingSettings } from '@/src/shared/types/Organizations'

/** The folder, under the app's documents, that holds queued photo files. */
export const QUEUE_DIRECTORY = 'submission-queue'

export type QueuedStatus = 'waiting' | 'uploading' | 'sending' | 'failed'

/** The Organization sharing the user confirmed before Finished. */
export interface QueuedSharing {
  selectedIds: string[]
  organizationNames?: Record<string, string>
  anonymous: boolean
  catalogVersion: string
  settings: SharingSettings
  epochs: Record<string, number>
  email: string | null
}

export interface QueuedSubmission {
  /** The Submission id: the Storage folder name. */
  id: string
  /** Only this account uploads the entry. */
  uid: string
  /** The history row that shows its status. */
  cacheId: string
  submission: SubmissionDraft
  cats: ObservedCat[]
  /** Boxes by cat id, in confirmation order. */
  boxes: Record<string, BoundingBox[]>
  photos: SubmissionPhoto[]
  sharing: QueuedSharing | null
  declines: { organizationIds: string[]; catalogVersion: string } | null
  status: QueuedStatus
  /** Failed attempts so far, for the retry delay. */
  attempts: number
  /** Epoch ms. The retry timer waits for this; other triggers do not. */
  nextAttemptAt?: number
  /** Why it was last refused, e.g. `quota_exceeded` or `photo_too_large`. */
  refusal?: string
}

interface QueueState {
  /** Oldest first: the order they are sent. */
  entries: QueuedSubmission[]
  add: (entry: QueuedSubmission) => void
  update: (id: string, patch: Partial<QueuedSubmission>) => void
  updatePhoto: (localId: string, patch: Partial<SubmissionPhoto>) => void
  remove: (id: string) => void
}

/** The queue's storage key: account deletion keeps it for other accounts. */
export const SUBMITTED_QUEUE_KEY = 'submitted-queue'
const STORE_VERSION = 1
type Persisted = Pick<QueueState, 'entries'>
const storage = createJSONStorage<Persisted>(() => asyncStorage)

/**
 * iOS moves the app's documents folder on an update, so a saved file uri is
 * rebuilt under today's folder.
 */
function rebase(uri: string): string {
  const at = uri.indexOf(`/${QUEUE_DIRECTORY}/`)
  return at < 0 ? uri : new File(Paths.document, uri.slice(at + 1)).uri
}

/** A restored entry: files found again, and nothing is running yet. */
function restore(entry: QueuedSubmission): QueuedSubmission {
  return {
    ...entry,
    status: entry.status === 'failed' ? 'failed' : 'waiting',
    photos: entry.photos.map((photo) => ({
      ...photo,
      uri: rebase(photo.uri),
      ...(photo.raw_uri && { raw_uri: rebase(photo.raw_uri) }),
    })),
  }
}

export const useSubmittedQueueStore = create<QueueState>()(
  persist(
    (set, get) => ({
      entries: [],
      add: (entry) =>
        set((s) => ({
          entries: [...s.entries.filter((e) => e.id !== entry.id), entry],
        })),
      update: (id, patch) =>
        set((s) => ({
          entries: s.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        })),
      updatePhoto: (localId, patch) => {
        // No write for a photo no entry holds: the draft's uploads report
        // here too, possibly before the saved queue has been read.
        const holds = (e: QueuedSubmission) =>
          e.photos.some((p) => p.local_id === localId)
        if (!get().entries.some(holds)) return
        set((s) => ({
          entries: s.entries.map((e) =>
            holds(e)
              ? {
                  ...e,
                  photos: e.photos.map((p) =>
                    p.local_id === localId ? { ...p, ...patch } : p,
                  ),
                }
              : e,
          ),
        }))
      },
      remove: (id) =>
        set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),
    }),
    {
      name: SUBMITTED_QUEUE_KEY,
      version: STORE_VERSION,
      storage,
      // Read on demand, before the first write (hydrateSubmittedQueue).
      skipHydration: true,
      partialize: (s): Persisted => ({ entries: s.entries }),
      merge: (persisted, current) => ({
        ...current,
        entries: ((persisted as Persisted | undefined)?.entries ?? []).map(
          restore,
        ),
      }),
    },
  ),
)

/** Reads the saved queue once. Throws when it cannot be read. */
export async function hydrateSubmittedQueue(): Promise<void> {
  const { persist: saved } = useSubmittedQueueStore
  if (saved.hasHydrated()) return
  await saved.rehydrate()
  if (!saved.hasHydrated()) throw new Error('Could not read the upload queue')
}

/**
 * The persist middleware writes without awaiting; this awaits the same write,
 * so an entry is durable before the draft that made it is cleared.
 */
export async function persistSubmittedQueue(): Promise<void> {
  if (!storage) throw new Error('Upload queue storage is unavailable')
  await storage.setItem(SUBMITTED_QUEUE_KEY, {
    state: { entries: useSubmittedQueueStore.getState().entries },
    version: STORE_VERSION,
  })
}

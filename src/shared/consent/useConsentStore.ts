/**
 * shared/consent/useConsentStore.ts
 * Persisted, reactive record of the data-collection disclosure acceptance
 * (src/features/permissions/screens/consent/). Anything that collects or transmits the data
 * described in that disclosure — photos, location, entered details —
 * must gate on `hasAcceptedConsent()` (plain check) or both `accepted` and
 * `acceptedVersion === CONSENT_VERSION` (reactive, for components/providers)
 * rather than assuming the consent screen was shown.
 *
 * Analytics is a separate, narrower opt-in captured on its own screen
 * (src/features/permissions/screens/analytics-consent/): it is `null` until answered, counts as denied, and is only
 * enabled via `setAnalyticsAccepted(true)`, independent of `markAccepted()`.
 * Gate analytics on `hasAcceptedAnalytics()`/`analyticsAccepted` in addition
 * to (not instead of) the overall consent check.
 *
 * Email updates are a third, separate opt-in (src/features/permissions/screens/email-opt-in/,
 * asked before the analytics screen; changeable in Settings). It is `null`
 * until the user answers, then true/false; only `setEmailOptIn(true)` enables it.
 * It is not part of the
 * data-collection disclosure, so declining never blocks the app.
 *
 * Scope (ADR-0009): the disclosure is accepted before sign-in and belongs to
 * the device. Analytics and email choices belong to the account in
 * `choicesUid`: `bindChoicesTo` clears them when another account (or none)
 * is signed in, so one account never inherits another's choices. Every
 * choice is also queued in `pendingRecords` for the server's consent
 * records (features/auth/lib/accountConsent.ts), which keep proof of it and
 * restore it on a new device.
 *
 * The analytics epoch (#537) also belongs to the account: it names the
 * account's PostHog distinct id (analytics/analyticsId.ts) and rises each
 * time Delete My Data erases the analytics person. It is never lowered.
 */

import { CONSENT_RECORDS_URL } from '@/src/shared/config/constants'
import { asyncStorage } from '@/src/shared/lib/storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { randomUUID } from 'expo-crypto'
import { useSyncExternalStore } from 'react'

export const CONSENT_VERSION = 3 // v3 explains the account-linked device permission history

export const DEVICE_PERMISSION_KINDS = [
  'device_camera',
  'device_location',
  'device_photo_library',
  'device_gallery_save',
] as const

export type DevicePermissionKind = (typeof DEVICE_PERMISSION_KINDS)[number]
export interface PermissionObservation {
  id: string
  installationId: string
  source: 'baseline' | 'change' | 'request'
  status: string
}

export type ConsentKind = 'data_collection' | 'analytics' | 'email_updates'
type DevicePermissionRecord = Omit<ConsentRecord, 'kind'> & {
  kind: DevicePermissionKind
  observation: Omit<PermissionObservation, 'installationId'>
}

/** One choice awaiting the server's consent records. */
export interface ConsentRecord {
  kind: ConsentKind
  granted: boolean
  version: number
  /** ISO 8601, device clock. Evidence only; the server orders by revision. */
  chosenAt: string
  /** The server revision this device had seen when the user chose. */
  basedOnRevision: number
}

/** Account choices as the server returns them, with its revision. */
export type ConsentChoices = Partial<
  Record<'analytics' | 'email_updates', { granted: boolean }>
> & {
  revision?: number
  /** Times Delete My Data erased the account's analytics person. */
  analyticsEpoch?: number
}

type AccountKind = 'analytics' | 'email_updates'
const ACCOUNT_KINDS: readonly AccountKind[] = ['analytics', 'email_updates']

/** Unsent records past this are dropped oldest first. */
export const MAX_PENDING_RECORDS = 50

interface ConsentState {
  accepted: boolean
  acceptedVersion: number | null
  /** When the current disclosure version was accepted (ISO 8601). */
  acceptedAt: string | null
  analyticsAccepted: boolean | null
  emailOptIn: boolean | null
  /**
   * The email choice has not reached the mailing list yet (failed sync, or
   * no address on the account then). Persisted, so a restart still retries.
   */
  emailSyncOwed: boolean
  /** The account the analytics and email choices belong to. */
  choicesUid: string | null
  activeUid: string | null
  pendingRecords: ConsentRecord[]
  permissionInstallationIds: Record<string, string>
  devicePermissionRecords: Record<
    string,
    (DevicePermissionRecord & { observation: PermissionObservation })[]
  >
  devicePermissionStatuses: Record<
    string,
    Partial<Record<DevicePermissionKind, string>>
  >
  recordDevicePermission: (uid: string, record: DevicePermissionRecord) => void
  acknowledgeDevicePermission: (
    uid: string,
    record: DevicePermissionRecord,
  ) => void
  /** Highest server revision seen for `choicesUid`. */
  serverRevision: number
  /** Highest analytics epoch seen for `choicesUid`; 0 when unknown. */
  analyticsEpoch: number
  /**
   * The account whose cached choices were confirmed by the server in this
   * process. Not persisted: a cached grant may have been revoked elsewhere.
   */
  verifiedUid: string | null
  markAccepted: () => void
  setAnalyticsAccepted: (enabled: boolean) => void
  setEmailOptIn: (enabled: boolean) => void
  /** The mailing list now holds `enabled` for `uid`: clear the debt if still current. */
  settleEmailSync: (uid: string, enabled: boolean) => void
  /** Scope account choices to `uid` (null: signed out). */
  bindChoicesTo: (uid: string | null) => void
  /**
   * Apply `uid`'s server choices: they replace cached ones, except a kind
   * with an unsent local choice. Marks the account verified.
   */
  restoreChoices: (uid: string, choices: ConsentChoices) => void
  /** Record a revision the server reported for `uid`. */
  noteServerRevision: (uid: string, revision: number) => void
  /** Record an analytics epoch the server reported for `uid`; never lowers. */
  noteAnalyticsEpoch: (uid: string, epoch: number) => void
  /**
   * Distrust `uid`'s cached choices until the server answers again, e.g.
   * when its analytics epoch may have changed unseen. Analytics stays shut
   * meanwhile when consent records are configured.
   */
  unverifyChoices: (uid: string) => void
  /** Acknowledge this record even if the queue moved while it was sending. */
  acknowledgeRecord: (record: ConsentRecord) => void
}

const record = (
  kind: ConsentKind,
  granted: boolean,
  basedOnRevision: number,
  chosenAt?: string,
): ConsentRecord => ({
  kind,
  granted,
  version: CONSENT_VERSION,
  chosenAt: chosenAt ?? new Date().toISOString(),
  basedOnRevision,
})

const queue = (pending: ConsentRecord[], ...added: ConsentRecord[]) =>
  [...pending, ...added].slice(-MAX_PENDING_RECORDS)

/** Record only for a bound account; binding records the rest. */
const bound = (uid: string | null) => uid !== null

/** A usable epoch: a non-negative integer. Anything else counts as 0. */
const validEpoch = (epoch: unknown): number =>
  typeof epoch === 'number' && Number.isInteger(epoch) && epoch > 0 ? epoch : 0

// Zustand never marks the store hydrated when the read fails (storage
// rejects, corrupt JSON, a throwing migrate), so gates would wait forever.
// A failed read settles hydration on the defaults instead: not accepted,
// so the user is asked again. Unknown means denied.
let readFailed = false
const readSettledListeners = new Set<() => void>()

export const useConsentStore = create<ConsentState>()(
  persist(
    (set, get) => ({
      accepted: false,
      acceptedVersion: null,
      acceptedAt: null,
      analyticsAccepted: null,
      emailOptIn: null,
      emailSyncOwed: false,
      choicesUid: null,
      activeUid: null,
      pendingRecords: [],
      permissionInstallationIds: {},
      devicePermissionRecords: {},
      devicePermissionStatuses: {},
      recordDevicePermission: (uid, entry) =>
        set((state) => {
          if (state.activeUid !== uid || state.choicesUid !== uid) return {}
          const statuses = state.devicePermissionStatuses[uid] ?? {}
          const previous = statuses[entry.kind]
          if (
            entry.observation.source !== 'request' &&
            previous === entry.observation.status
          )
            return {}
          const installationId =
            state.permissionInstallationIds[uid] ?? randomUUID()
          return {
            permissionInstallationIds: {
              ...state.permissionInstallationIds,
              [uid]: installationId,
            },
            devicePermissionStatuses: {
              ...state.devicePermissionStatuses,
              [uid]: { ...statuses, [entry.kind]: entry.observation.status },
            },
            devicePermissionRecords: {
              ...state.devicePermissionRecords,
              [uid]: [
                ...(state.devicePermissionRecords[uid] ?? []),
                {
                  ...entry,
                  observation: {
                    ...entry.observation,
                    installationId,
                    source:
                      entry.observation.source === 'request'
                        ? 'request'
                        : previous === undefined
                          ? 'baseline'
                          : 'change',
                  },
                },
              ],
            },
          }
        }),
      acknowledgeDevicePermission: (uid, entry) =>
        set((state) => ({
          devicePermissionRecords: {
            ...state.devicePermissionRecords,
            [uid]: (state.devicePermissionRecords[uid] ?? []).filter(
              (pending) => pending.observation.id !== entry.observation.id,
            ),
          },
        })),
      serverRevision: 0,
      analyticsEpoch: 0,
      verifiedUid: null,
      markAccepted: () => {
        const acceptedAt = new Date().toISOString()
        set((s) => ({
          accepted: true,
          acceptedVersion: CONSENT_VERSION,
          acceptedAt,
          pendingRecords: bound(s.choicesUid)
            ? queue(
                s.pendingRecords,
                record('data_collection', true, s.serverRevision, acceptedAt),
              )
            : s.pendingRecords,
        }))
      },
      setAnalyticsAccepted: (enabled) =>
        set((s) => ({
          analyticsAccepted: enabled,
          pendingRecords: bound(s.choicesUid)
            ? queue(
                s.pendingRecords,
                record('analytics', enabled, s.serverRevision),
              )
            : s.pendingRecords,
        })),
      setEmailOptIn: (enabled) =>
        set((s) => ({
          emailOptIn: enabled,
          emailSyncOwed: true,
          pendingRecords: bound(s.choicesUid)
            ? queue(
                s.pendingRecords,
                record('email_updates', enabled, s.serverRevision),
              )
            : s.pendingRecords,
        })),
      settleEmailSync: (uid, enabled) =>
        set((s) =>
          s.choicesUid === uid && s.emailOptIn === enabled
            ? { emailSyncOwed: false }
            : {},
        ),
      bindChoicesTo: (uid) => {
        const s = get()
        if (s.choicesUid === uid) {
          if (s.activeUid !== uid) set({ activeUid: uid })
          return
        }
        const accepted = hasAcceptedConsent()
        const disclosure = accepted
          ? [record('data_collection', true, 0, s.acceptedAt ?? undefined)]
          : []
        // Another account's unsent records cannot be sent for it any more.
        set({
          choicesUid: uid,
          activeUid: uid,
          analyticsAccepted: null,
          emailOptIn: null,
          emailSyncOwed: false,
          serverRevision: 0,
          analyticsEpoch: 0,
          verifiedUid: null,
          pendingRecords: uid === null ? [] : disclosure,
        })
      },
      restoreChoices: (uid, choices) =>
        set((s) => {
          if (s.choicesUid !== uid) return {}
          const local = {
            analytics: s.analyticsAccepted,
            email_updates: s.emailOptIn,
          }
          for (const kind of ACCOUNT_KINDS) {
            const server = choices?.[kind]?.granted
            const unsent = s.pendingRecords.some((r) => r.kind === kind)
            if (!unsent && typeof server === 'boolean') local[kind] = server
          }
          const revision = choices?.revision
          return {
            analyticsAccepted: local.analytics,
            emailOptIn: local.email_updates,
            serverRevision:
              typeof revision === 'number'
                ? Math.max(s.serverRevision, revision)
                : s.serverRevision,
            // Set with verifiedUid in one update: analytics never sends
            // under an epoch the server has not confirmed.
            analyticsEpoch: Math.max(
              s.analyticsEpoch,
              validEpoch(choices?.analyticsEpoch),
            ),
            verifiedUid: uid,
          }
        }),
      noteServerRevision: (uid, revision) =>
        set((s) =>
          s.choicesUid === uid && revision > s.serverRevision
            ? { serverRevision: revision }
            : {},
        ),
      noteAnalyticsEpoch: (uid, epoch) =>
        set((s) =>
          s.choicesUid === uid && validEpoch(epoch) > s.analyticsEpoch
            ? { analyticsEpoch: epoch }
            : {},
        ),
      unverifyChoices: (uid) =>
        set((s) => (s.verifiedUid === uid ? { verifiedUid: null } : {})),
      acknowledgeRecord: (record) =>
        set((s) => ({
          pendingRecords: s.pendingRecords.filter(
            (pending) => pending !== record,
          ),
        })),
    }),
    {
      name: 'consent-store',
      storage: createJSONStorage(() => asyncStorage),
      version: 2,
      // v0 kept analytics and email choices across sign-out, so they have
      // no trustworthy owner: keep the device disclosure, drop the account
      // choices. Sign-in restores the account's own from the server, or
      // asks again. v1 builds could hold such choices adopted by a legacy
      // marker; they are dropped the same way.
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Partial<ConsentState>
        // The epoch arrived without a version bump: a missing or damaged
        // value reads as 0.
        if (version >= 2) {
          const current: Partial<ConsentState> = {
            ...state,
            analyticsEpoch: validEpoch(state.analyticsEpoch),
          }
          return current as ConsentState
        }
        const migrated: Partial<ConsentState> = {
          accepted: state.accepted ?? false,
          acceptedVersion: state.acceptedVersion ?? null,
          acceptedAt: state.acceptedAt ?? null,
          analyticsAccepted: null,
          emailOptIn: null,
          emailSyncOwed: false,
          choicesUid: null,
          pendingRecords: [],
          serverRevision: 0,
          analyticsEpoch: 0,
        }
        return migrated as ConsentState
      },
      onRehydrateStorage: () => {
        readFailed = false
        return (_state, error) => {
          if (!error) return
          console.warn('[consent] could not read saved consent', error)
          readFailed = true
          readSettledListeners.forEach((listener) => listener())
        }
      },
      partialize: (s) => ({
        accepted: s.accepted,
        acceptedVersion: s.acceptedVersion,
        acceptedAt: s.acceptedAt,
        analyticsAccepted: s.analyticsAccepted,
        emailOptIn: s.emailOptIn,
        emailSyncOwed: s.emailSyncOwed,
        choicesUid: s.choicesUid,
        pendingRecords: s.pendingRecords,
        permissionInstallationIds: s.permissionInstallationIds,
        devicePermissionRecords: s.devicePermissionRecords,
        devicePermissionStatuses: s.devicePermissionStatuses,
        serverRevision: s.serverRevision,
        analyticsEpoch: s.analyticsEpoch,
      }),
    },
  ),
)

/** The analytics epoch of `uid` on a state snapshot: 0 for any other account. */
export function analyticsEpochFor(
  s: Pick<ConsentState, 'choicesUid' | 'analyticsEpoch'>,
  uid: string,
): number {
  return s.choicesUid === uid ? s.analyticsEpoch : 0
}

/** Plain (non-hook) check for use outside React components, e.g. utils/analytics.ts. */
export function hasAcceptedConsent(): boolean {
  const { accepted, acceptedVersion } = useConsentStore.getState()
  return accepted && acceptedVersion === CONSENT_VERSION
}

/** Plain (non-hook) check for use outside React components, e.g. utils/analytics.ts. */
export function hasAcceptedAnalytics(): boolean {
  return analyticsAcceptedFor(useConsentStore.getState())
}

/**
 * The analytics gate on a state snapshot, for selectors too: the active
 * account's own opt-in, confirmed by the server in this process when
 * consent records are configured (a cached grant may have been revoked on
 * another device).
 */
export function analyticsAcceptedFor(
  s: Pick<
    ConsentState,
    'activeUid' | 'choicesUid' | 'analyticsAccepted' | 'verifiedUid'
  >,
  uid: string | null = s.activeUid,
): boolean {
  return (
    uid !== null &&
    s.activeUid === uid &&
    s.choicesUid === uid &&
    s.analyticsAccepted === true &&
    (!CONSENT_RECORDS_URL || s.verifiedUid === uid)
  )
}

/**
 * True once the persisted consent choices are read back, or the read failed
 * (then the defaults stand: not accepted). Until then every check above
 * reads the defaults, so a gate acting before this sends a consented user
 * back through onboarding.
 */
export function useConsentHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const unsubscribe = useConsentStore.persist.onFinishHydration(onChange)
      readSettledListeners.add(onChange)
      return () => {
        unsubscribe()
        readSettledListeners.delete(onChange)
      }
    },
    () => useConsentStore.persist.hasHydrated() || readFailed,
  )
}

/**
 * features/organizations/sharing/hooks/useSubmissionSharing.ts
 * The Submission's sharing card: which nearby organizations get this
 * Sighting, with what, and the confirmation that covers exactly that.
 * The draft follows the directory and the account's preferred
 * organizations; any change to it clears the confirmation.
 */

import { applySharingConstants } from '@/src/features/organizations/config/sharingFields'
import { useEffect } from 'react'
import { useAuth } from '@/src/features/auth/lib/useAuth'
import { useOrganizationDirectory } from '@/src/features/organizations/hooks/useOrganizationDirectory'
import {
  EMPTY_ORGANIZATION_ACCOUNT,
  useOrganizationSharingStore,
} from '@/src/features/organizations/hooks/useOrganizationSharingStore'
import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { reconcileSharingDraft } from '@/src/features/organizations/lib/draft'
import { sharingSignature } from '@/src/features/organizations/sharing/lib/consent'
import { includedSummary } from '@/src/features/organizations/sharing/lib/sharing'
import {
  useSubmissionStore,
  type OrganizationSharingDraft,
} from '@/src/shared/hooks/useSubmissionStore'
import { formatDate } from '@/src/shared/utils/formatDateTime'

export function useSubmissionSharing() {
  const { user } = useAuth()
  const enabled = useOrganizationsFlag((s) => s.enabled)
  const hydrated = useOrganizationSharingStore((s) => s.hydrated)
  const submission = useSubmissionStore((s) => s.submission)
  const storedDraft = useSubmissionStore((s) => s.organizationSharing)
  const setDraft = useSubmissionStore((s) => s.setOrganizationSharing)
  const setReportInjured = useSubmissionStore((s) => s.setReportInjured)
  const account = useOrganizationSharingStore((s) =>
    user
      ? (s.accounts[user.uid] ?? EMPTY_ORGANIZATION_ACCOUNT)
      : EMPTY_ORGANIZATION_ACCOUNT,
  )
  const { latitude, longitude } = submission
  const directory = useOrganizationDirectory(latitude, longitude)
  // A draft another account left behind is not this account's.
  const draft = storedDraft?.ownerUid === user?.uid ? storedDraft : null
  const hasLocation = latitude != null && longitude != null

  useEffect(() => {
    if (!user || !enabled || !hydrated || !directory.cache || !hasLocation)
      return
    const next = reconcileSharingDraft(draft, {
      ownerUid: user.uid,
      preferredIds: account.preferredIds,
      catalogVersion: directory.cache.version,
      organizations: directory.organizations,
    })
    if (next !== draft) setDraft(next)
  }, [
    user,
    enabled,
    hydrated,
    directory.cache,
    hasLocation,
    account.preferredIds,
    draft,
    setDraft,
    directory.organizations,
  ])

  const signature =
    draft && user
      ? sharingSignature(draft, account, submission, user.email)
      : null

  /** Any change to what is shared clears the confirmation. */
  const patch = (value: Partial<OrganizationSharingDraft>) => {
    if (draft) setDraft({ ...draft, ...value, confirmedSignature: null })
  }

  const selectedIds = draft?.selectedIds ?? []
  const contactShown = !!draft && !draft.anonymous
  const settings = applySharingConstants(account.settings)

  return {
    visible: enabled && !!user && hydrated,
    reportInjured: submission.report_injured === true,
    setReportInjured,
    hasLocation,
    directory,
    savedCoverageDate: directory.cache
      ? formatDate(directory.cache.fetchedAt)
      : null,
    isSelected: (id: string) => selectedIds.includes(id),
    /** Picking or clearing an organization withdraws its decline. */
    setSelected: (id: string, checked: boolean) =>
      patch({
        selectedIds: checked
          ? [...new Set([...selectedIds, id])]
          : selectedIds.filter((selected) => selected !== id),
        declinedIds: draft?.declinedIds?.filter((d) => d !== id) ?? [],
      }),
    sharing: selectedIds.length > 0,
    anonymous: draft?.anonymous ?? true,
    setAnonymous: (anonymous: boolean) => patch({ anonymous }),
    includedFields: includedSummary(settings, draft?.anonymous ?? true),
    /** Contact values shown for a named share; null hides the line. */
    contact: {
      email: contactShown && settings.fields.email ? (user?.email ?? '') : null,
      name: contactShown && settings.fields.name ? settings.name : null,
      phone: contactShown && settings.fields.phone ? settings.phone : null,
    },
    confirmed: !!draft && draft.confirmedSignature === signature,
    setConfirmed: (checked: boolean) => {
      if (draft)
        setDraft({ ...draft, confirmedSignature: checked ? signature : null })
    },
    /**
     * Always offered while organizations are, also after every box is
     * cleared. The decline is sent with the Sighting (send.ts), so each
     * receipt names the Sighting it covers.
     */
    canDecline: !!draft && directory.organizations.length > 0,
    decline: () =>
      patch({
        selectedIds: [],
        declinedIds: directory.organizations.map((org) => org.id),
      }),
  }
}

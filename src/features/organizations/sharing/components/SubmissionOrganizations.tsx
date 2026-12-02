import { SHARING_DISCLOSURE_VERSION } from '@/src/features/organizations/lib/permissions'
import { useEffect } from 'react'
import { Text } from '@/src/shared/ui/atoms/Text'
import {
  commonCopy,
  formatCopy,
  organizationCopy,
} from '@/src/shared/config/text'
import { router } from 'expo-router'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { useAuth } from '@/src/features/auth/lib/useAuth'
import {
  useSubmissionStore,
  type OrganizationSharingDraft,
} from '@/src/shared/hooks/useSubmissionStore'
import { reconcileSharingDraft } from '@/src/features/organizations/lib/draft'
import { useOrganizationDirectory } from '@/src/features/organizations/hooks/useOrganizationDirectory'
import {
  useOrganizationSharingStore,
  persistOrganizationSharing,
  EMPTY_ORGANIZATION_ACCOUNT,
} from '@/src/features/organizations/hooks/useOrganizationSharingStore'
import { useOrganizationsFlag } from '@/src/features/organizations/hooks/useOrganizationsFlag'
import { sharingSignature } from '@/src/features/organizations/sharing/lib/consent'
import { includedSummary } from '@/src/features/organizations/sharing/lib/sharing'
import { CheckboxRow } from '@/src/shared/ui/molecules/CheckboxRow'
import { styles } from '@/src/features/organizations/components/styles'

export function SubmissionOrganizations() {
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
  const directory = useOrganizationDirectory(
    submission.latitude,
    submission.longitude,
  )
  const draft = storedDraft?.ownerUid === user?.uid ? storedDraft : null
  useEffect(() => {
    if (
      !user ||
      !enabled ||
      !hydrated ||
      !directory.cache ||
      submission.latitude == null ||
      submission.longitude == null
    )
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
    submission.latitude,
    submission.longitude,
    account.preferredIds,
    draft,
    setDraft,
    directory.organizations,
  ])
  if (!enabled || !user || !hydrated) return null
  const copy = organizationCopy.submission
  const signature = draft
    ? sharingSignature(draft, account, submission, user.email)
    : null
  const patch = (value: Partial<OrganizationSharingDraft>) => {
    if (draft) setDraft({ ...draft, ...value, confirmedSignature: null })
  }
  return (
    <GlassSurface kind="card" style={styles.card}>
      <Text style={styles.title}>{copy.title}</Text>
      <CheckboxRow
        label={copy.injuredCat}
        checked={submission.report_injured === true}
        onChange={setReportInjured}
      />
      <Text style={styles.hint}>{copy.noContactNotice}</Text>
      {submission.latitude == null || submission.longitude == null ? (
        <Text style={styles.body}>{copy.locationNeeded}</Text>
      ) : (
        <>
          {directory.loading && (
            <Text style={styles.hint}>{copy.updatingCoverage}</Text>
          )}
          {(!directory.online || directory.refreshFailed) && (
            <Text style={styles.hint}>
              {directory.cache
                ? formatCopy(copy.savedCoverage, {
                    date: new Date(
                      directory.cache.fetchedAt,
                    ).toLocaleDateString(),
                  })
                : directory.online
                  ? copy.coverageUnavailable
                  : copy.connectForCoverage}
            </Text>
          )}
          {directory.refreshFailed && (
            <TextButton
              onPress={() => {
                void directory.refresh()
              }}
            >
              {copy.retryCoverage}
            </TextButton>
          )}
          {!directory.loading &&
            directory.cache &&
            !directory.organizations.length && (
              <Text style={styles.body}>
                {directory.online && !directory.refreshFailed
                  ? copy.noCoverage
                  : copy.noSavedCoverage}
              </Text>
            )}
          {directory.organizations.map((org) => (
            <CheckboxRow
              key={org.id}
              label={org.name}
              checked={draft?.selectedIds.includes(org.id) ?? false}
              onChange={(checked) =>
                patch({
                  selectedIds: checked
                    ? [...(draft?.selectedIds ?? []), org.id]
                    : (draft?.selectedIds.filter((id) => id !== org.id) ?? []),
                })
              }
            />
          ))}
        </>
      )}
      {!!draft?.selectedIds.length && (
        <>
          <CheckboxRow
            label={copy.anonymous}
            checked={draft.anonymous}
            onChange={(anonymous) => patch({ anonymous })}
          />
          <Text style={styles.body}>
            {formatCopy(copy.included, {
              fields: includedSummary(account.settings, draft.anonymous),
            })}
          </Text>
          {!draft.anonymous && account.settings.fields.email && (
            <Text style={styles.hint}>
              {formatCopy(copy.emailValue, {
                email: user.email ?? commonCopy.notAvailable,
              })}
            </Text>
          )}
          {!draft.anonymous && account.settings.fields.name && (
            <Text style={styles.hint}>
              {formatCopy(copy.nameValue, {
                name: account.settings.name || commonCopy.notConfigured,
              })}
            </Text>
          )}
          {!draft.anonymous && account.settings.fields.phone && (
            <Text style={styles.hint}>
              {formatCopy(copy.phoneValue, {
                phone: account.settings.phone || commonCopy.notConfigured,
              })}
            </Text>
          )}
          <Text style={styles.hint}>{copy.revocationDisclosure}</Text>
          <CheckboxRow
            label={copy.confirmSharing}
            checked={draft.confirmedSignature === signature}
            onChange={(checked) =>
              setDraft({
                ...draft,
                confirmedSignature: checked ? signature : null,
              })
            }
          />
          <TextButton
            onPress={() => {
              if (!draft) return
              const sharing = useOrganizationSharingStore.getState()
              for (const organizationId of draft.selectedIds) {
                sharing.enqueue(user.uid, {
                  action: 'decline',
                  organizationId,
                  catalogVersion: draft.catalogVersion,
                  disclosureVersion: SHARING_DISCLOSURE_VERSION,
                })
              }
              patch({ selectedIds: [] })
              void persistOrganizationSharing()
                .then(() => sharing.sync(user.uid))
                .catch(() => {
                  // The sharing outbox remains available for the next sync.
                })
            }}
          >
            {copy.declineSharing}
          </TextButton>
        </>
      )}
      <TextButton onPress={() => router.push('/(home-tabs)/settings')}>
        {copy.configureFields}
      </TextButton>
    </GlassSurface>
  )
}

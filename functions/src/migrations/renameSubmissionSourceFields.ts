/**
 * #623 migration: a Submission's `location_type` and `time_type` are now
 * `location_source` and `time_source`. Rewrites every stored metadata.json
 * and every Firestore submission backup that still uses the old names. Run
 * it with scripts/migrate-submission-source-fields.mjs, after deploying the
 * functions: each rewritten metadata.json re-runs the finalize triggers,
 * which embed photo metadata and refresh backups.
 */
import { getStorage } from 'firebase-admin/storage'
import { openFirestore } from '../firestoreDb'
import { METADATA_FILE_NAME, SUBMISSIONS_ROOT } from '../submissionLayout'

const RENAMED: Readonly<Record<string, string>> = {
  location_type: 'location_source',
  time_type: 'time_source',
}

const code = (error: unknown) => (error as { code?: unknown } | null)?.code

/**
 * Use this function to rename the old fields in one metadata.json text.
 * Returns null when the text needs no change or is not a Submission.
 */
export function renameSubmissionSourceFields(json: string): string | null {
  let metadata: unknown
  try {
    metadata = JSON.parse(json)
  } catch {
    return null
  }
  const submission = (metadata as { submission?: unknown } | null)?.submission
  if (typeof submission !== 'object' || submission === null) return null
  const fields = submission as Record<string, unknown>
  let changed = false
  for (const [from, to] of Object.entries(RENAMED)) {
    if (!(from in fields)) continue
    if (!(to in fields)) fields[to] = fields[from]
    delete fields[from]
    changed = true
  }
  return changed ? JSON.stringify(metadata) : null
}

export interface MigrationReport {
  metadataFiles: number
  backups: number
}

/** Use this function to migrate one bucket and its project's backups. */
export async function migrateSubmissionSourceFields(
  bucketName: string,
  { dryRun }: { dryRun: boolean },
): Promise<MigrationReport> {
  const report: MigrationReport = { metadataFiles: 0, backups: 0 }
  const [files] = await getStorage()
    .bucket(bucketName)
    .getFiles({
      prefix: SUBMISSIONS_ROOT,
      matchGlob: `**/${METADATA_FILE_NAME}`,
    })
  for (const file of files) {
    const [info] = await file.getMetadata()
    const [bytes] = await file.bucket
      .file(file.name, { generation: info.generation })
      .download()
    const renamed = renameSubmissionSourceFields(bytes.toString('utf8'))
    if (renamed === null) continue
    report.metadataFiles++
    if (dryRun) continue
    try {
      await file.save(renamed, {
        resumable: false,
        contentType: info.contentType,
        metadata: { metadata: info.metadata },
        // The app may resend this metadata.json meanwhile; keep its copy:
        // https://docs.cloud.google.com/storage/docs/request-preconditions
        preconditionOpts: { ifGenerationMatch: Number(info.generation) },
      })
    } catch (error) {
      if (code(error) !== 412) throw error
      console.warn('[migration] changed during the run; rerun', file.name)
    }
  }

  const db = openFirestore()
  const backups = await db.collectionGroup('submissionBackups').get()
  for (const backup of backups.docs) {
    const renamed = renameSubmissionSourceFields(
      String(backup.get('metadataJson') ?? ''),
    )
    if (renamed === null) continue
    report.backups++
    if (dryRun) continue
    // The backup trigger rewrites this document for each metadata.json the
    // Storage pass saves. A transaction retries against its write:
    // https://firebase.google.com/docs/firestore/manage-data/transactions
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(backup.ref)
      const next = renameSubmissionSourceFields(
        String(current.get('metadataJson') ?? ''),
      )
      if (next !== null) transaction.update(backup.ref, { metadataJson: next })
    })
  }
  return report
}

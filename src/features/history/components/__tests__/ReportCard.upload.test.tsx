import { act, render, screen } from '@testing-library/react-native'
import { useSubmittedQueueStore } from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
import { ReportCard } from '@/src/features/history/components/ReportCard'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'
import { queuedSubmission } from '@/src/test-utils/queueFixtures'
import type { SubmissionCacheFile } from '@/src/shared/lib/submissionCache'

const row: SubmissionCacheFile = {
  id: 'row',
  created_at: '2026-08-01T10:00:00.000Z',
  updated_at: '2026-08-01T10:00:00.000Z',
  status: 'Sending',
  metadata: { location_method: 'device', time_method: 'device' },
  cats: [],
}

// Failure caught (#581): a submitted Sighting that shows no upload status, or
// keeps a stale one after it has been sent.
it('shows how far a queued Sighting is, why it waits, then nothing once sent', async () => {
  useSubmittedQueueStore.getState().add(
    queuedSubmission({
      photos: [
        submissionPhoto({ local_id: 'a', uploaded: true }),
        submissionPhoto({ local_id: 'b' }),
      ],
      status: 'uploading',
    }),
  )
  await render(<ReportCard cache={row} resumableId={undefined} />)
  expect(screen.getByText('1 of 2 photos uploaded')).toBeOnTheScreen()
  expect(screen.queryByText('Upload will retry')).toBeNull()

  await act(async () => {
    useSubmittedQueueStore.getState().update('sub', { status: 'failed' })
  })
  expect(screen.getByText('Upload will retry')).toBeOnTheScreen()

  await act(async () => useSubmittedQueueStore.getState().remove('sub'))
  expect(screen.queryByText('1 of 2 photos uploaded')).toBeNull()
})

import { withDeadline } from '@/src/shared/lib/deadline'

/**
 * Requests that must not hang (consent records, Download My Data) share
 * this deadline. If the signal never aborted, a timed-out request would
 * keep the connection open; if a caller's own abort were ignored, a page
 * the person left would still act on the answer.
 */

/** Work that only ends when aborted, as fetch does. */
const untilAborted = (signal: AbortSignal, seen: AbortSignal[]) => {
  seen.push(signal)
  return new Promise<never>((_, reject) =>
    signal.addEventListener('abort', () => reject(new Error('aborted'))),
  )
}

it('past the deadline, aborts the work and rejects with the timeout error', async () => {
  const seen: AbortSignal[] = []
  await expect(
    withDeadline(
      10,
      () => new Error('late'),
      (signal) => untilAborted(signal, seen),
    ),
  ).rejects.toThrow('late')
  expect(seen[0].aborted).toBe(true)
})

it('a caller’s abort reaches the work', async () => {
  const caller = new AbortController()
  const seen: AbortSignal[] = []
  const run = withDeadline(
    60_000,
    () => new Error('late'),
    (signal) => untilAborted(signal, seen),
    { signal: caller.signal },
  )

  caller.abort()

  await expect(run).rejects.toThrow('aborted')
  expect(seen[0].aborted).toBe(true)
})

it('work that finishes in time answers, and its signal stays open', async () => {
  let kept: AbortSignal | undefined
  const answer = await withDeadline(
    60_000,
    () => new Error('late'),
    async (signal) => {
      kept = signal
      return 'done'
    },
  )
  expect(answer).toBe('done')
  expect(kept?.aborted).toBe(false)
})

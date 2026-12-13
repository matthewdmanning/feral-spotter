/**
 * shared/lib/deadline.ts
 * One deadline for a whole request, token lookup included. Past `ms` the
 * work's signal aborts and the call rejects with `onTimeout()`. A caller's
 * own `signal` (the person left the page) aborts the work too.
 */

export async function withDeadline<T>(
  ms: number,
  onTimeout: () => Error,
  work: (signal: AbortSignal) => Promise<T>,
  options: { signal?: AbortSignal } = {},
): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const outer = options.signal
  if (outer?.aborted) abort()
  outer?.addEventListener('abort', abort)
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      // Reject first: aborting settles the work at once, and the race
      // must report the timeout, not the abort it causes.
      reject(onTimeout())
      abort()
    }, ms)
  })
  const running = work(controller.signal)
  // Once the deadline wins, the aborted work rejects too; nobody waits on it.
  running.catch(() => undefined)
  try {
    return await Promise.race([running, deadline])
  } finally {
    clearTimeout(timer)
    outer?.removeEventListener('abort', abort)
  }
}

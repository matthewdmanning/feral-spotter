/**
 * Runs `work` on every item, at most `limit` at a time, and resolves once
 * all are done. A rejection rejects the whole run: a caller that must
 * carry on past one failure catches inside `work`.
 */
export async function forEachLimit<T>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0
  const worker = async () => {
    while (next < items.length) await work(items[next++])
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  )
}

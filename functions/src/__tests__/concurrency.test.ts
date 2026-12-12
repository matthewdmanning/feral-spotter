import { forEachLimit } from '../concurrency'

/**
 * The export reads up to 250 metadata.json files and the sweep deletes in
 * bulk through this pool. A pool that skips an item drops a Sighting from
 * a copy; one that ignores its limit floods Storage.
 */
it('runs every item, never more than the limit at once', async () => {
  const items = Array.from({ length: 25 }, (_, i) => i)
  const done: number[] = []
  let running = 0
  let peak = 0
  await forEachLimit(items, 4, async (item) => {
    running++
    peak = Math.max(peak, running)
    await new Promise((resolve) => setTimeout(resolve, 1))
    done.push(item)
    running--
  })
  expect(done.sort((a, b) => a - b)).toEqual(items)
  expect(peak).toBe(4)
})

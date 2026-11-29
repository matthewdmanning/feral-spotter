/**
 * A fake mailing-list service for erasure tests. Excluded from the build.
 */

import type { EmailListProvider } from '../email/EmailListProvider'

/**
 * Returns an `EmailListProvider` whose `remove` runs the given step.
 * Subscribing and unsubscribing do nothing: erasure never calls them.
 */
export function fakeEmailProvider(
  remove: (email: string) => Promise<void>,
): EmailListProvider {
  return {
    subscribe: async () => {},
    unsubscribe: async () => {},
    remove,
  }
}

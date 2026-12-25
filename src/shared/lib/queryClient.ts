import { captureHandledError } from '@/src/shared/analytics/analytics'
import {
  MutationCache,
  QueryCache,
  QueryClient,
  isCancelledError,
} from '@tanstack/react-query'

// React Query catches request errors itself, so report them here.
function report(source: string, error: unknown) {
  if (!isCancelledError(error)) captureHandledError(source)
}

/**
 * Requests report their own failures; the user chooses when to retry.
 * AppProviders creates one client for the app; tests create one per test.
 */
export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => report('[query]', error),
    }),
    mutationCache: new MutationCache({
      onError: (error) => report('[mutation]', error),
    }),
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
}

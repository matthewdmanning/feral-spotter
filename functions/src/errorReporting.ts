import { PostHog } from 'posthog-node'

/** Reports one error with context. Never throws. */
export type ReportError = (
  error: unknown,
  properties: Record<string, unknown>,
) => Promise<void>

// Server errors belong to no person: the app sends analytics only with
// consent, so these carry no user id and make no person profile.
const DISTINCT_ID = 'feral-spotter-functions'

let client: PostHog | undefined

/**
 * Use this function to report Functions errors to PostHog error tracking.
 * Without a token it only logs, so tests and emulators need no project.
 */
export function createPostHogErrorReporter(config: {
  token: string
  host: string
}): ReportError {
  return async (error, properties) => {
    console.error('[reportError]', properties, error)
    if (!config.token) return
    client ??= new PostHog(config.token, { host: config.host })
    try {
      // Immediate: the runtime may freeze once the handler returns.
      await client.captureExceptionImmediate(error, {
        distinctId: DISTINCT_ID,
        properties: { ...properties, $process_person_profile: false },
      })
    } catch (reportFailure) {
      console.error('[reportError] PostHog capture failed', reportFailure)
    }
  }
}

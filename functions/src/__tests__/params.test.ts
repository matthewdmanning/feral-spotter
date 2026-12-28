import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * #538: the PostHog erasers call a private, personal-API-key endpoint.
 * PostHog serves those only on its app host (us.posthog.com); its
 * ingestion host (us.i.posthog.com) serves public capture endpoints.
 */
const params = Object.fromEntries(
  readFileSync(join(__dirname, '..', '..', '.env'), 'utf8')
    .split('\n')
    .filter((line) => line.includes('='))
    .map((line) => line.split('=', 2) as [string, string]),
)

it('points the erasers at PostHog’s private API host, not an ingestion host', () => {
  const host = new URL(params.POSTHOG_API_HOST)
  expect(host.protocol).toBe('https:')
  expect(host.hostname).not.toMatch(/\.i\.posthog\.com$/)
  expect(params).not.toHaveProperty('POSTHOG_HOST')
})

it('sends error capture to PostHog’s ingestion host', () => {
  const host = new URL(params.POSTHOG_INGESTION_HOST)
  expect(host.protocol).toBe('https:')
  expect(host.hostname).toMatch(/\.i\.posthog\.com$/)
})

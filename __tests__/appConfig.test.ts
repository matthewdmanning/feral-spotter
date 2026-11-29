/**
 * app.config.js variant handling. A stable APK must not be a release candidate
 * unless APP_VARIANT=rc is set at build time. If either direction breaks,
 * stable builds get treated as release candidates, or release candidates are
 * indistinguishable from stable (#454).
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const appConfig = require('../app.config.js') as (ctx: {
  config: Record<string, unknown>
}) => {
  name: string
  extra: { isReleaseCandidate: boolean }
  android: { package?: string }
}

const base = {
  name: 'feral-spotter',
  extra: {},
  android: { package: 'com.mmanning.feralspotter' },
}

describe('app.config.js APP_VARIANT', () => {
  const original = process.env.APP_VARIANT
  afterEach(() => {
    if (original === undefined) delete process.env.APP_VARIANT
    else process.env.APP_VARIANT = original
  })

  it('is stable when APP_VARIANT is unset', () => {
    delete process.env.APP_VARIANT
    const out = appConfig({ config: base })
    expect(out.extra.isReleaseCandidate).toBe(false)
    expect(out.name).toBe('feral-spotter')
  })

  it('is stable for any other APP_VARIANT value', () => {
    process.env.APP_VARIANT = 'prerelease'
    expect(appConfig({ config: base }).extra.isReleaseCandidate).toBe(false)
  })

  it('is a release candidate, labelled, with the same applicationId', () => {
    process.env.APP_VARIANT = 'rc'
    const out = appConfig({ config: base })
    expect(out.extra.isReleaseCandidate).toBe(true)
    expect(out.name).toBe('feral-spotter (rc)')
    expect(out.android.package).toBe('com.mmanning.feralspotter')
  })
})

/**
 * Email sign-in links (#400) open the app only if the build declares the link
 * domain: an Android App Link filter and an iOS associated domain. Without
 * the variable neither may appear, or the build claims a domain it has not
 * been given.
 */
describe('app.config.js email link domain', () => {
  type LinkConfig = {
    android: {
      intentFilters?: {
        autoVerify: boolean
        data: { scheme: string; host: string; pathPrefix: string }[]
      }[]
    }
    ios: { associatedDomains?: string[] }
  }
  const build = () => appConfig({ config: base }) as unknown as LinkConfig
  const original = process.env.EXPO_PUBLIC_EMAIL_LINK_DOMAIN
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_EMAIL_LINK_DOMAIN
    else process.env.EXPO_PUBLIC_EMAIL_LINK_DOMAIN = original
  })

  it('adds no filter or associated domain when the domain is unset', () => {
    delete process.env.EXPO_PUBLIC_EMAIL_LINK_DOMAIN
    const out = build()
    expect(out.android.intentFilters).toBeUndefined()
    expect(out.ios.associatedDomains).toBeUndefined()
  })

  it('verifies the link path on the domain on both platforms', () => {
    process.env.EXPO_PUBLIC_EMAIL_LINK_DOMAIN = 'link.example.test'
    const out = build()
    expect(out.android.intentFilters).toEqual([
      expect.objectContaining({
        autoVerify: true,
        data: [
          {
            scheme: 'https',
            host: 'link.example.test',
            pathPrefix: '/__/auth/links',
          },
        ],
      }),
    ])
    expect(out.ios.associatedDomains).toEqual(['applinks:link.example.test'])
  })
})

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
  scheme?: string
  extra: { isReleaseCandidate: boolean; isDevFlavor: boolean }
  android: { package?: string; googleServicesFile?: string }
  ios?: Record<string, unknown>
}

const base = {
  name: 'feral-spotter',
  scheme: 'feralspotter',
  extra: {},
  android: {
    package: 'com.mmanning.feralspotter',
    googleServicesFile: './google-services.json',
  },
  ios: {
    bundleIdentifier: 'com.mmanning.feralspotter',
    usesAppleSignIn: true,
  },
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

  it('keeps the release Firebase config and scheme when not dev', () => {
    delete process.env.APP_VARIANT
    const out = appConfig({ config: base })
    expect(out.extra.isDevFlavor).toBe(false)
    expect(out.scheme).toBe('feralspotter')
    expect(out.android.googleServicesFile).toBe('./google-services.json')
  })

  it('is a dev flavor with its own id, scheme and Firebase config', () => {
    process.env.APP_VARIANT = 'dev'
    const out = appConfig({ config: base })
    expect(out.extra.isDevFlavor).toBe(true)
    expect(out.extra.isReleaseCandidate).toBe(false)
    expect(out.name).toBe('feral-spotter (dev)')
    expect(out.scheme).toBe('feralspotter-dev')
    expect(out.android.package).toBe('com.mmanning.feralspotter.dev')
    expect(out.android.googleServicesFile).toBe('./google-services.dev.json')
    expect(out.ios).toMatchObject({
      bundleIdentifier: 'com.mmanning.feralspotter.dev',
      googleServicesFile: './GoogleService-Info.dev.plist',
    })
  })

  it('keeps the release iOS id and Firebase file when not dev', () => {
    delete process.env.APP_VARIANT
    expect(appConfig({ config: base }).ios).toEqual({
      bundleIdentifier: 'com.mmanning.feralspotter',
      googleServicesFile: './GoogleService-Info.plist',
      usesAppleSignIn: true,
    })
  })

  it('takes the iOS Firebase file path from EAS Build when set', () => {
    process.env.GOOGLE_SERVICE_INFO_PLIST = '/eas/GoogleService-Info.plist'
    try {
      expect(appConfig({ config: base }).ios).toMatchObject({
        googleServicesFile: '/eas/GoogleService-Info.plist',
      })
    } finally {
      delete process.env.GOOGLE_SERVICE_INFO_PLIST
    }
  })
})

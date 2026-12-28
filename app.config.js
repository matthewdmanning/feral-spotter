// APP_VARIANT picks the build flavor:
//   unset  stable build.
//   rc     release candidate. It sets extra.isReleaseCandidate, which
//          src/shared/config/constants.ts reads as IS_RELEASE_CANDIDATE. The
//          applicationId is deliberately unchanged: google-services.json is
//          bound to it.
//   dev    development build for the separate dev Firebase project. It has its
//          own applicationId, URL scheme and google-services.dev.json, so it
//          installs beside the release build.
const { execSync } = require('node:child_process')
const semver = require('semver')

const isReleaseCandidate = () => process.env.APP_VARIANT === 'rc'
const isDev = () => process.env.APP_VARIANT === 'dev'

// .github/workflows/release.yml sets APP_VERSION (the release tag) and
// ANDROID_VERSION_CODE (the run number). A local build uses the latest v* tag
// and versionCode 1.
const latestReleaseTag = () => {
  try {
    return execSync('git describe --tags --abbrev=0 --match "v*"', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return '0.0.0'
  }
}

const releaseVersion = semver.valid(
  process.env.APP_VERSION ?? latestReleaseTag(),
)
if (!releaseVersion) {
  throw new Error(`APP_VERSION is not SemVer: ${process.env.APP_VERSION}`)
}

module.exports = ({ config }) => ({
  ...config,
  // Launcher label tells a release candidate install apart from a stable one.
  name: isReleaseCandidate()
    ? `${config.name} (rc)`
    : isDev()
      ? `${config.name} (dev)`
      : config.name,
  // A dev build must not claim the release build's feralspotter:// links.
  scheme: isDev() ? `${config.scheme}-dev` : config.scheme,
  // X.Y.Z only: iOS CFBundleShortVersionString accepts only numeric parts.
  version: semver.coerce(releaseVersion).version,
  extra: {
    ...config.extra,
    isReleaseCandidate: isReleaseCandidate(),
    isDevFlavor: isDev(),
    posthogProjectToken: process.env.POSTHOG_PROJECT_TOKEN,
    posthogHost: process.env.POSTHOG_HOST,
  },
  ios: {
    ...config.ios,
    // The dev Firebase project registers its iOS app under this id.
    bundleIdentifier: isDev()
      ? `${config.ios?.bundleIdentifier}.dev`
      : config.ios?.bundleIdentifier,
    // The plist is git-ignored, so EAS Build passes its path in a file variable.
    googleServicesFile:
      process.env.GOOGLE_SERVICE_INFO_PLIST ??
      (isDev()
        ? './GoogleService-Info.dev.plist'
        : './GoogleService-Info.plist'),
  },
  android: {
    ...config.android,
    // The dev Firebase project registers its Android app under this id.
    package: isDev()
      ? `${config.android?.package}.dev`
      : config.android?.package,
    googleServicesFile: isDev()
      ? './google-services.dev.json'
      : config.android?.googleServicesFile,
    // Full SemVer, e.g. 0.2.1-rc.1, becomes the Gradle versionName.
    version: releaseVersion,
    versionCode: Number(process.env.ANDROID_VERSION_CODE ?? 1),
    config: {
      ...config.android?.config,
      googleMaps: {
        apiKey: process.env.ANDROID_GEOLOCATOR,
      },
    },
  },
})

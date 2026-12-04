const { withProjectBuildGradle } = require('expo/config-plugins')

// Pins compileSdkVersion and targetSdkVersion to Android 17 (API 37) so all
// Expo Android builds (debug, release, and unit tests) match
// apps/feral-camera-android instead of keeping React Native's default
// targetSdk 36. Expo's expo-root-project plugin keeps values already set on
// rootProject.ext.
const SDK_VERSION = 37
const MARKER = '// withSdkVersion'

module.exports = function withSdkVersion(config) {
  return withProjectBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      throw new Error(
        `[withSdkVersion] Expected Groovy build.gradle, got ${modConfig.modResults.language}`,
      )
    }
    const { contents } = modConfig.modResults
    if (!contents.includes(MARKER)) {
      const extBlock = `${MARKER}\next {\n  compileSdkVersion = ${SDK_VERSION}\n  targetSdkVersion = ${SDK_VERSION}\n}\n\n`
      const anchor = 'apply plugin: "expo-root-project"'
      if (contents.includes(anchor)) {
        modConfig.modResults.contents = contents.replace(
          anchor,
          `${extBlock}${anchor}`,
        )
      } else {
        modConfig.modResults.contents = `${contents}\n${extBlock}`
      }
    }
    return modConfig
  })
}

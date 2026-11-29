const { AndroidConfig } = require('expo/config-plugins')

// Pins the Kotlin Gradle plugin. The generated android/build.gradle reads
// android.kotlinVersion; without it, AGP 9.2.1 pulls in Kotlin 2.2.10, which
// the Kotlin docs do not fully support with AGP 9. Kotlin 2.4.20 or later is
// the first line that fully supports AGP 9.2.1 and Gradle 9.4.1. Expo's Kotlin
// compiler plugins (pika-compiler 1.1.0, expo-modules-v2-compiler-plugin 0.2.7)
// publish one build per Kotlin version; 2.4.20 is the newest they cover.
const KOTLIN_VERSION = '2.4.20'

module.exports =
  AndroidConfig.BuildProperties.createBuildGradlePropsConfigPlugin(
    [
      {
        propName: 'android.kotlinVersion',
        propValueGetter: () => KOTLIN_VERSION,
      },
    ],
    'withKotlinVersion',
  )

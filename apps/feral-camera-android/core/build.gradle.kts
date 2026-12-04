// The shared camera core. Its sources live in the Expo module, so the React
// Native app and this app compile the same files. See
// docs/adr/0010-shared-android-camera-core.md.
plugins {
  alias(libs.plugins.android.library)
}

val sharedCore = rootProject.file("../../modules/native-identification-camera/android/core/src")

android {
  namespace = "feralspotter.camera.core"
  compileSdk = libs.versions.compileSdk.get().toInt()

  defaultConfig {
    minSdk = libs.versions.minSdk.get().toInt()
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  // With built-in Kotlin, an added Kotlin folder must go on the kotlin set.
  sourceSets {
    getByName("main") {
      kotlin.srcDir(sharedCore.resolve("main/java"))
    }
    getByName("test") {
      kotlin.srcDir(sharedCore.resolve("test/java"))
    }
  }
}

dependencies {
  api(libs.camera.core)
  api(libs.camera.camera2)
  api(libs.camera.lifecycle)
  api(libs.camera.view)
  implementation(libs.androidx.tracing)

  testImplementation(libs.junit)
}

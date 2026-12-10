// AGP 9 compiles Kotlin itself (built-in Kotlin), so no module applies
// org.jetbrains.kotlin.android.
plugins {
  alias(libs.plugins.android.application) apply false
  alias(libs.plugins.android.library) apply false
  alias(libs.plugins.kotlin.compose) apply false
}

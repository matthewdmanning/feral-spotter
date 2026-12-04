package feralspotter.camera.app

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Gallery file names for a capture. Pure, so a JVM test runs it. It uses
 * SimpleDateFormat, not java.time, because minSdk 24 predates java.time and
 * this app does not desugar.
 */
object PhotoFileNames {

  /** "FeralCamera_20261204_163000", without an extension. */
  fun baseName(epochMs: Long, zone: TimeZone = TimeZone.getDefault()): String {
    val format = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).apply { timeZone = zone }
    return "FeralCamera_" + format.format(Date(epochMs))
  }

  fun jpeg(baseName: String) = "$baseName.jpg"

  fun dng(baseName: String) = "$baseName.dng"
}

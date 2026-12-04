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

  /**
   * The first base name whose files are all free: [baseName] itself, then
   * "_1", "_2" and so on. [taken] says whether a base name is in use. Two
   * saves in the same second then get distinct names, and a JPEG and its DNG
   * keep one shared base name.
   */
  fun firstFree(baseName: String, taken: (String) -> Boolean): String {
    if (!taken(baseName)) return baseName
    var n = 1
    while (taken("${baseName}_$n")) n += 1
    return "${baseName}_$n"
  }
}

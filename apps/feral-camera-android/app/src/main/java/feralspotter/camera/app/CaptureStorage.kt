package feralspotter.camera.app

import android.content.Context
import java.io.File

/**
 * Where captures wait before they are saved, shared or discarded. Both folders
 * sit under the app's cache directory, which Android may clear when the device
 * runs short of space. res/xml/file_paths.xml exposes [CAPTURES_DIR] to the
 * FileProvider, so the share sheet can read both.
 */
class CaptureStorage(context: Context) {
  val jpegDirectory = File(context.cacheDir, CAPTURES_DIR)
  val rawDirectory = File(jpegDirectory, RAW_DIR)

  /**
   * Deletes captures older than [CacheSweep.MAX_AGE_MS]. A shared file is not
   * deleted at once, because the receiving app may read it later; this sweep
   * removes it in the end.
   */
  fun sweep(nowMs: Long = System.currentTimeMillis()) {
    val files = listOf(jpegDirectory, rawDirectory)
      .flatMap { it.listFiles()?.toList().orEmpty() }
      .filter { it.isFile }
    val expired = CacheSweep.expired(
      files.map { CacheSweep.Entry(it.absolutePath, it.lastModified()) },
      nowMs
    ).toSet()
    files.filter { it.absolutePath in expired }.forEach { it.delete() }
  }

  companion object {
    const val CAPTURES_DIR = "captures"
    const val RAW_DIR = "raw"
  }
}

/** Which cached captures are old enough to delete. Pure, so a JVM test runs it. */
object CacheSweep {
  const val MAX_AGE_MS = 24L * 60 * 60 * 1000

  data class Entry(val path: String, val lastModifiedMs: Long)

  fun expired(entries: List<Entry>, nowMs: Long, maxAgeMs: Long = MAX_AGE_MS): List<String> =
    entries.filter { nowMs - it.lastModifiedMs > maxAgeMs }.map { it.path }
}

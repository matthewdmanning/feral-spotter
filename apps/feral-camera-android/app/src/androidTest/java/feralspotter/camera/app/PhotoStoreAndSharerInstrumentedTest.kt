package feralspotter.camera.app

import android.content.Context
import androidx.core.content.FileProvider
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import feralspotter.camera.core.CapturedPhoto
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.io.IOException

/**
 * Instrumented tests for MediaStore persistence and FileProvider sharing on a
 * real Android device/emulator filesystem and content resolver.
 */
@RunWith(AndroidJUnit4::class)
class PhotoStoreAndSharerInstrumentedTest {

  private val context: Context
    get() = ApplicationProvider.getApplicationContext()

  private val minimalJpeg = byteArrayOf(
    0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte(), 0x00, 0x10,
    'J'.code.toByte(), 'F'.code.toByte(), 'I'.code.toByte(), 'F'.code.toByte(), 0x00,
    0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xFF.toByte(), 0xD9.toByte()
  )

  private val minimalDng = byteArrayOf(
    0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00
  )

  @Test
  fun photoStoreWritesAndCleansPairedJpegAndDngInMediaStore() {
    val storage = CaptureStorage(context)
    storage.jpegDirectory.mkdirs()
    storage.rawDirectory.mkdirs()
    val jpegFile = File(storage.jpegDirectory, "test_pair.jpg").apply { writeBytes(minimalJpeg) }
    val dngFile = File(storage.rawDirectory, "test_pair.dng").apply { writeBytes(minimalDng) }

    val photo = CapturedPhoto(
      jpegFile = jpegFile,
      rawFile = dngFile,
      width = 100,
      height = 100,
      captureMode = "maximize_quality",
      captureSettings = emptyMap()
    )

    val resolver = context.contentResolver
    var saved: PhotoStore.Saved? = null
    try {
      saved = PhotoStore(context).save(photo, nowMs = 1_796_401_805_000L)
      val rawUri = saved.raw
      assertNotNull("DNG URI should be returned when rawFile is present", rawUri)

      val jpegBytes = resolver.openInputStream(saved.jpeg)?.use { it.readBytes() }
      val dngBytes = resolver.openInputStream(rawUri!!)?.use { it.readBytes() }
      assertArrayEquals(minimalJpeg, jpegBytes)
      assertArrayEquals(minimalDng, dngBytes)
    } finally {
      saved?.let {
        runCatching { resolver.delete(it.jpeg, null, null) }
        it.raw?.let { raw -> runCatching { resolver.delete(raw, null, null) } }
      }
      jpegFile.delete()
      dngFile.delete()
    }
  }

  @Test
  fun photoStoreRollsBackJpegWhenDngReadFails() {
    val storage = CaptureStorage(context)
    storage.jpegDirectory.mkdirs()
    storage.rawDirectory.mkdirs()
    val jpegFile = File(storage.jpegDirectory, "rollback_test.jpg").apply { writeBytes(minimalJpeg) }
    val missingDng = File(storage.rawDirectory, "does_not_exist.dng").apply { delete() }

    val photo = CapturedPhoto(
      jpegFile = jpegFile,
      rawFile = missingDng,
      width = 100,
      height = 100,
      captureMode = "maximize_quality",
      captureSettings = emptyMap()
    )

    val fixedTimeMs = 1_796_401_809_000L
    val expectedPrefix = PhotoFileNames.baseName(fixedTimeMs)
    val startSec = System.currentTimeMillis() / 1000L - 5L
    val resolver = context.contentResolver

    try {
      assertThrows(IOException::class.java) {
        PhotoStore(context).save(photo, nowMs = fixedTimeMs)
      }
      val leftover = DeviceTestSupport.queryFeralCameraMedia(resolver, startSec)
        .filter { it.displayName.startsWith(expectedPrefix) }
      assertEquals("Failed DNG insert must roll back the already-written JPEG", 0, leftover.size)
    } finally {
      jpegFile.delete()
    }
  }

  @Test
  fun fileProviderExposesBothJpegAndDngUnderCaptures() {
    val storage = CaptureStorage(context)
    storage.jpegDirectory.mkdirs()
    storage.rawDirectory.mkdirs()
    val jpegFile = File(storage.jpegDirectory, "share_test.jpg").apply { writeBytes(minimalJpeg) }
    val dngFile = File(storage.rawDirectory, "share_test.dng").apply { writeBytes(minimalDng) }

    try {
      val authority = "${context.packageName}.fileprovider"
      val jpegUri = FileProvider.getUriForFile(context, authority, jpegFile)
      val dngUri = FileProvider.getUriForFile(context, authority, dngFile)

      assertTrue(jpegUri.toString().startsWith("content://$authority/"))
      assertTrue(dngUri.toString().startsWith("content://$authority/"))

      val resolver = context.contentResolver
      assertArrayEquals(minimalJpeg, resolver.openInputStream(jpegUri)?.use { it.readBytes() })
      assertArrayEquals(minimalDng, resolver.openInputStream(dngUri)?.use { it.readBytes() })
    } finally {
      jpegFile.delete()
      dngFile.delete()
    }
  }
}

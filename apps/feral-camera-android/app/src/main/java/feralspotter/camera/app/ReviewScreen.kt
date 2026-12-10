package feralspotter.camera.app

import android.Manifest
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/** One capture, with Save, Share and Discard. */
@Composable
fun ReviewScreen(
  review: Screen.Review,
  onSave: () -> Unit,
  onShare: () -> Unit,
  onDiscard: () -> Unit,
  onDone: () -> Unit,
  onStorageDenied: () -> Unit,
  needsLegacyStoragePermission: Boolean
) {
  val photo = review.photo
  var bitmap by remember(photo.jpegFile) { mutableStateOf<ImageBitmap?>(null) }
  LaunchedEffect(photo.jpegFile) {
    bitmap = withContext(Dispatchers.IO) { decodeUpright(photo.jpegFile, MAX_PREVIEW_EDGE) }
  }

  // API 24-28 only: saving to Pictures/ needs the legacy storage permission.
  val storagePermission = rememberLauncherForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { granted -> if (granted) onSave() else onStorageDenied() }

  Column(modifier = Modifier.fillMaxSize().background(Color.Black).safeDrawingPadding()) {
    Box(modifier = Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
      bitmap?.let {
        Image(
          bitmap = it,
          contentDescription = null,
          contentScale = ContentScale.Fit,
          modifier = Modifier.fillMaxSize()
        )
      }
    }

    Text(
      stringResource(
        R.string.review_details,
        photo.width,
        photo.height,
        stringResource(UserLabels.captureMode(photo.captureMode))
      ),
      color = Color.White,
      modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
    )
    if (photo.rawFile != null) {
      Text(
        stringResource(R.string.raw_attached),
        color = Color.White,
        modifier = Modifier.padding(horizontal = 16.dp)
      )
    }
    when (review.saveState) {
      SaveState.Saved -> StatusText(stringResource(R.string.saved))
      SaveState.Failed -> StatusText(stringResource(R.string.save_failed))
      SaveState.StorageDenied -> StatusText(stringResource(R.string.storage_denied))
      else -> Unit
    }

    // The primary action takes a full-width row, and the other two share the
    // row below, so labels have room at large font scale.
    Column(
      modifier = Modifier.fillMaxWidth().padding(16.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
      if (review.saveState == SaveState.Saved) {
        Button(onClick = onDone, modifier = Modifier.fillMaxWidth()) {
          Text(stringResource(R.string.done))
        }
      } else {
        Button(
          onClick = {
            if (needsLegacyStoragePermission) {
              storagePermission.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE)
            } else {
              onSave()
            }
          },
          enabled = review.saveState != SaveState.Saving,
          modifier = Modifier.fillMaxWidth()
        ) {
          Text(stringResource(R.string.save))
        }
      }
      Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedButton(onClick = onShare, modifier = Modifier.weight(1f)) {
          Text(stringResource(R.string.share), textAlign = TextAlign.Center)
        }
        OutlinedButton(
          onClick = onDiscard,
          enabled = review.saveState != SaveState.Saving,
          modifier = Modifier.weight(1f)
        ) {
          Text(stringResource(R.string.discard), textAlign = TextAlign.Center)
        }
      }
    }
  }
}

@Composable
private fun StatusText(text: String) {
  Text(text, color = Color.White, modifier = Modifier.padding(horizontal = 16.dp))
}

private const val MAX_PREVIEW_EDGE = 2048

/**
 * Decodes the JPEG small enough for the screen and turns it upright. The
 * stored pixels are unrotated; the EXIF orientation says how to show them.
 */
private fun decodeUpright(file: File, maxEdge: Int): ImageBitmap? {
  val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeFile(file.absolutePath, bounds)
  if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

  val sample = DecodeSampling.sampleSize(bounds.outWidth, bounds.outHeight, maxEdge)
  val decoded = BitmapFactory.decodeFile(
    file.absolutePath,
    BitmapFactory.Options().apply { inSampleSize = sample }
  ) ?: return null

  val orientation = try {
    ExifInterface(file.absolutePath)
      .getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
  } catch (error: Throwable) {
    ExifInterface.ORIENTATION_NORMAL
  }
  val matrix = Matrix()
  when (orientation) {
    ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
    ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
    ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
    ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
    ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
    ExifInterface.ORIENTATION_TRANSPOSE -> { matrix.postRotate(90f); matrix.postScale(-1f, 1f) }
    ExifInterface.ORIENTATION_TRANSVERSE -> { matrix.postRotate(270f); matrix.postScale(-1f, 1f) }
    else -> return decoded.asImageBitmap()
  }
  val upright = try {
    Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
  } catch (error: Throwable) {
    decoded.recycle()
    return null
  }
  if (upright !== decoded) decoded.recycle()
  return upright.asImageBitmap()
}

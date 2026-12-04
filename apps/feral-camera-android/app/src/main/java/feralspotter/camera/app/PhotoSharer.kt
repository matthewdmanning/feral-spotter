package feralspotter.camera.app

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import feralspotter.camera.core.CapturedPhoto

/**
 * Sends a capture through the Android share sheet. The files stay in the
 * cache: the receiving app may read them after this returns, so the cache
 * sweep deletes them later, not this.
 */
object PhotoSharer {

  fun share(context: Context, photo: CapturedPhoto, chooserTitle: String) {
    val authority = "${context.packageName}.fileprovider"
    val uris = buildList {
      add(FileProvider.getUriForFile(context, authority, photo.jpegFile))
      photo.rawFile?.let { add(FileProvider.getUriForFile(context, authority, it)) }
    }

    val send = if (uris.size == 1) {
      Intent(Intent.ACTION_SEND).apply {
        type = PhotoStore.MIME_JPEG
        putExtra(Intent.EXTRA_STREAM, uris[0])
      }
    } else {
      Intent(Intent.ACTION_SEND_MULTIPLE).apply {
        type = "image/*"
        putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList<Uri>(uris))
      }
    }
    // ClipData carries the read grant through the chooser to the target app.
    send.clipData = ClipData.newRawUri(null, uris[0]).apply {
      uris.drop(1).forEach { addItem(ClipData.Item(it)) }
    }
    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

    context.startActivity(Intent.createChooser(send, chooserTitle))
  }
}

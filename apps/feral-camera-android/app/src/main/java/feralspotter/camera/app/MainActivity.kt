package feralspotter.camera.app

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import feralspotter.camera.core.CameraSessionController
import feralspotter.camera.core.CameraSessionListener

/**
 * The single activity. It owns the CameraSessionController, which binds its
 * CameraX session to this activity's lifecycle, so the camera stops while the
 * app is in the background and resumes when it returns.
 *
 * The manifest locks portrait and handles configuration changes itself, so a
 * rotation does not recreate the activity and its controller.
 */
class MainActivity : ComponentActivity() {
  private val viewModel: CameraViewModel by viewModels()

  private lateinit var controller: CameraSessionController

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
    )

    val storage = CaptureStorage(this)
    controller = CameraSessionController(
      context = this,
      listener = object : CameraSessionListener {
        override fun onReady(fields: Map<String, Any>) = viewModel.onCameraReady(
          (fields["availableFieldConditions"] as? List<*>)?.filterIsInstance<String>()
        )

        override fun onAvailableFieldConditions(names: List<String>) =
          viewModel.onAvailableFieldConditions(names)

        override fun onError(message: String) = viewModel.onCameraError(message)

        override fun onDiagnostic(fields: Map<String, Any>) = viewModel.onDiagnostic(fields)
      },
      lifecycleOwner = { this },
      jpegDirectory = storage.jpegDirectory,
      rawDirectory = storage.rawDirectory
    )

    setContent {
      FeralCameraApp(viewModel = viewModel, controller = controller)
    }
  }

  override fun onDestroy() {
    controller.release()
    super.onDestroy()
  }
}

package feralspotter.camera.app

import android.app.Application
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import feralspotter.camera.core.CapturedPhoto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** What the app shows: the live camera, or one capture under review. */
sealed interface Screen {
  data object Camera : Screen

  data class Review(
    val photo: CapturedPhoto,
    val saveState: SaveState = SaveState.NotSaved
  ) : Screen
}

enum class SaveState { NotSaved, Saving, Saved, Failed, StorageDenied }

data class CameraUiState(
  val settings: CameraSettings = CameraSettings(),
  val screen: Screen = Screen.Camera,
  /** True from the shutter press until the capture settles; blocks a second press. */
  val capturing: Boolean = false,
  val cameraReady: Boolean = false,
  /** The last camera or capture error, shown until the next success. */
  val error: UserError? = null,
  /** The most recent diagnostic events, newest last. */
  val diagnostics: List<String> = emptyList(),
  val settingsOpen: Boolean = false,
  /** FieldCondition telemetry names this camera can run; null until the core reports them. */
  val availableFieldConditions: List<String>? = null
)

/**
 * Screen state for the native camera app. It holds no Context-bound camera
 * object: the activity owns the CameraSessionController, because the
 * controller holds views and must not outlive the activity.
 */
class CameraViewModel(application: Application) : AndroidViewModel(application) {
  private val storage = CaptureStorage(application)
  private val photoStore = PhotoStore(application)

  private val _state = MutableStateFlow(CameraUiState())
  val state: StateFlow<CameraUiState> = _state.asStateFlow()

  init {
    viewModelScope.launch(Dispatchers.IO) { storage.sweep() }
  }

  fun updateSettings(change: (CameraSettings) -> CameraSettings) {
    _state.update { it.copy(settings = change(it.settings)) }
  }

  fun cycleFlash() = updateSettings { it.copy(flash = it.flash.next()) }

  fun flipLens() = updateSettings { it.copy(lens = it.lens.flipped()) }

  fun setSettingsOpen(open: Boolean) = _state.update { it.copy(settingsOpen = open) }

  fun onCameraReady(availableFieldConditions: List<String>? = null) = _state.update {
    it.copy(
      cameraReady = true,
      error = null,
      availableFieldConditions = availableFieldConditions ?: it.availableFieldConditions
    )
  }

  fun onAvailableFieldConditions(names: List<String>) =
    _state.update { it.copy(availableFieldConditions = names) }

  /** [message] is the core's raw text: it goes to logcat, and the user sees a plain message. */
  fun onCameraError(message: String) {
    Log.w(LOG_TAG, "camera error: $message")
    _state.update { it.copy(cameraReady = false, error = UserError.CAMERA_UNAVAILABLE) }
  }

  fun onDiagnostic(fields: Map<String, Any>) = _state.update {
    val line = DiagnosticLine.format(fields)
    it.copy(diagnostics = (it.diagnostics + line).takeLast(DiagnosticLine.KEEP))
  }

  /** Returns false when a capture is already running; the caller then does nothing. */
  fun beginCapture(): Boolean {
    var started = false
    _state.update {
      // Set on every attempt, so a retried update cannot leave a stale value.
      started = !it.capturing && it.screen == Screen.Camera
      if (started) it.copy(capturing = true) else it
    }
    return started
  }

  // A capture that lands while the settings dialog is open closes it, so the
  // dialog does not reappear over the camera after review.
  fun onCaptured(photo: CapturedPhoto) = _state.update {
    it.copy(capturing = false, error = null, settingsOpen = false, screen = Screen.Review(photo))
  }

  /** [code] is a CaptureErrorCodes value; [message] goes to logcat only. */
  fun onCaptureFailed(code: String, message: String?) {
    Log.w(LOG_TAG, "capture failed: $code ${message.orEmpty()}")
    _state.update { it.copy(capturing = false, error = UserError.fromCaptureCode(code)) }
  }

  /** API 24-28: the user refused storage access, so the photo was not saved. */
  fun onStorageDenied() {
    val review = _state.value.screen as? Screen.Review ?: return
    setSaveState(review.photo, SaveState.StorageDenied)
  }

  fun save() {
    val review = _state.value.screen as? Screen.Review ?: return
    if (review.saveState == SaveState.Saving || review.saveState == SaveState.Saved) return
    setSaveState(review.photo, SaveState.Saving)
    viewModelScope.launch {
      val result = withContext(Dispatchers.IO) {
        runCatching { photoStore.save(review.photo) }
      }
      setSaveState(review.photo, if (result.isSuccess) SaveState.Saved else SaveState.Failed)
    }
  }

  private fun setSaveState(photo: CapturedPhoto, saveState: SaveState) = _state.update {
    val review = it.screen as? Screen.Review
    if (review == null || review.photo != photo) it else it.copy(screen = review.copy(saveState = saveState))
  }

  /** Deletes the cached files and returns to the camera. Ignored while a save is running. */
  fun discard() {
    val review = _state.value.screen as? Screen.Review ?: return
    if (review.saveState == SaveState.Saving) return
    viewModelScope.launch(Dispatchers.IO) {
      review.photo.jpegFile.delete()
      review.photo.rawFile?.delete()
    }
    _state.update { it.copy(screen = Screen.Camera) }
  }

  /**
   * Returns to the camera and keeps the cached files, because a share may
   * still be reading them. The cache sweep deletes them later.
   */
  fun backToCamera() = _state.update { it.afterBackToCamera() }
}

internal fun CameraUiState.afterBackToCamera(): CameraUiState =
  if ((screen as? Screen.Review)?.saveState == SaveState.Saving) this else copy(screen = Screen.Camera)

/** One diagnostic event as a short line for the on-screen overlay. Pure. */
object DiagnosticLine {
  const val KEEP = 8

  fun format(fields: Map<String, Any>): String {
    val event = fields["event"]?.toString() ?: "event"
    val rest = fields.filterKeys { it != "event" }.entries.joinToString(" ") { "${it.key}=${it.value}" }
    return if (rest.isEmpty()) event else "$event $rest"
  }
}

private const val LOG_TAG = "FeralCamera"

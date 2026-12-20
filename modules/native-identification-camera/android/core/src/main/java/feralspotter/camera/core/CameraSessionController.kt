package feralspotter.camera.core

import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.ImageFormat
import android.graphics.drawable.GradientDrawable
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.TotalCaptureResult
import android.media.ExifInterface
import android.os.Build
import android.os.Process
import android.os.SystemClock
import android.util.Log
import android.util.Range
import android.view.ScaleGestureDetector
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.camera2.interop.camera2Interop
import androidx.camera.camera2.interop.cameraCharacteristics
import androidx.camera.camera2.interop.cameraId
import androidx.camera.core.Camera
import androidx.camera.core.CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalZeroShutterLag
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.core.SessionConfig
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.extensions.ExtensionMode
import androidx.camera.extensions.ExtensionsManager
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import androidx.tracing.Trace
import androidx.tracing.trace
import java.io.File
import java.util.Locale
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Perfetto section and counter names, and the logcat tag, for the startup to
 * first-capture benchmark. Each name has the same prefix so a trace can be
 * filtered to this camera. The macrobenchmark looks for these exact names.
 */
private const val PERF_TAG = "FeralCamPerf"
private const val SECTION_PROVIDER = "FeralCam:providerReady"
private const val SECTION_BIND = "FeralCam:bindCamera"
private const val SECTION_UNBIND = "FeralCam:unbindCamera"
private const val SECTION_FIRST_FRAME = "FeralCam:bindToFirstFrame"
private const val SECTION_CAPTURE = "FeralCam:capture"
private const val SECTION_RESOLVE = "FeralCam:resolveDimensions"
private const val COUNTER_FRAME_INTERVAL = "FeralCam:frameIntervalUs"

/** The cache subfolder RAW+JPEG captures write their DNGs to by default. */
private const val RAW_SIDECAR_DIR = "raw-sidecars"

/** Milliseconds since this process was forked, the zero point of a cold start. */
private fun msSinceProcessStart(): Long =
  SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime()

/**
 * The CameraX session behind both camera hosts: the Expo view in the React
 * Native app and the native camera app. It owns the session and
 * nothing else. It has no Expo or React Native dependency; the host owns
 * layout, touch routing and where reports go (CameraSessionListener).
 *
 * Why CameraX and not Camera2: the camera needs a preview and image capture,
 * which CameraX exposes as use cases bound to an Android lifecycle, and CameraX
 * handles the session, threading and device-quirk work that a Camera2
 * implementation would have to reproduce. Android recommends CameraX unless the
 * app needs a low-level Camera2 capability.
 *
 * OPEN GATE — whether that stays true depends on identification work that has
 * not been decided. If an on-device denoiser or a bounding-box detector needs a
 * RAW artifact, Camera2 may become necessary. Before replacing CameraX, write
 * down: the required artifact (DNG alone, or JPEG plus DNG); whether
 * motion-priority and zero-shutter-lag must stay enabled alongside it; which
 * downstream step consumes each file; and the exact CameraX capability or
 * output-mode combination that blocks the requirement. Query CameraX's runtime
 * output-format set and validate the chosen mode on representative physical
 * devices rather than assuming from the documentation.
 *
 * CameraX already writes RAW+JPEG for the low_light and fine_detail field
 * capture configs (FieldCaptureConfig.kt) where the device lists it. The DNG
 * lands in [rawDirectory] beside the JPEG and is returned as the photo's
 * rawFile.
 *
 * Threading: every public method must be called on the main thread. Bind,
 * unbind, capture and focus share main-thread state.
 *
 * @param lifecycleOwner read at each bind, because a host may not know its
 *   activity until then.
 * @param jpegDirectory where each capture's JPEG is written.
 * @param rawDirectory where each RAW+JPEG capture's DNG is written.
 */
class CameraSessionController(
  private val context: Context,
  private val listener: CameraSessionListener,
  private val lifecycleOwner: () -> LifecycleOwner?,
  private val jpegDirectory: File = context.cacheDir,
  private val rawDirectory: File = File(context.cacheDir, RAW_SIDECAR_DIR)
) {
  /** The preview. The host adds it to its layout and sizes it. */
  val previewView = PreviewView(context).apply {
    layoutParams = ViewGroup.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT
    )
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }

  // Pinch to zoom is a view zoom: the PreviewView is scaled on screen and the
  // sensor stays at 1x. CameraX zoom crops every bound use case, so a sensor
  // zoom would crop the saved photo too. The photo must stay full field and
  // full resolution, so the zoom here only magnifies what the user looks at.
  // The zoom always centres on the preview. The scale is kept in `viewZoom`
  // and copied onto previewView by applyViewZoom. Its limits are the one place
  // the zoom range is set.
  var viewZoom = ViewZoom.initial()
    private set

  /**
   * Feed a ScaleGestureDetector built on this listener with the host's touch
   * stream. The host decides when it claims the gesture.
   */
  val scaleGestureListener: ScaleGestureDetector.OnScaleGestureListener =
    object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
      override fun onScale(detector: ScaleGestureDetector): Boolean {
        applyViewZoom(viewZoom.scaledBy(detector.scaleFactor))
        return true
      }

      // One event per pinch, not one per frame of it. A run that shows both
      // pinch_ended and focus_requested is the evidence that the touch listener
      // lets tap and pinch coexist.
      override fun onScaleEnd(detector: ScaleGestureDetector) {
        diagnostic(
          "pinch_ended",
          mapOf(
            "view_zoom" to viewZoom.scale.toDouble(),
            // Stays 1.0 if the photo is still full field. -1 means the session
            // went away before the pinch ended.
            "sensor_zoom_ratio" to
              (boundSession?.camera?.cameraInfo?.zoomState?.value?.zoomRatio?.toDouble() ?: -1.0),
            "camera_position" to position
          )
        )
      }
    }

  /**
   * The current multiplier, such as "2.3x", shown only while zoomed in. The
   * host adds it to its layout and places it; a host that draws its own label
   * can leave it out and use CameraSessionListener.onViewZoomChanged.
   */
  val zoomLabel = TextView(context).apply {
    visibility = View.GONE
    setTextColor(Color.WHITE)
    textSize = ZOOM_LABEL_TEXT_SP
    val density = context.resources.displayMetrics.density
    val padding = (ZOOM_LABEL_PADDING_DP * density).toInt()
    setPadding(padding * 2, padding, padding * 2, padding)
    background = GradientDrawable().apply {
      setColor(ZOOM_LABEL_BACKGROUND)
      cornerRadius = ZOOM_LABEL_RADIUS_DP * density
    }
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  private fun applyViewZoom(zoom: ViewZoom) {
    viewZoom = zoom
    previewView.scaleX = zoom.scale
    previewView.scaleY = zoom.scale
    val zoomed = pinchZoom && zoom.isZoomed
    zoomLabel.visibility = if (zoomed) View.VISIBLE else View.GONE
    if (zoomed) zoomLabel.text = String.format(Locale.US, "%.1f×", zoom.scale)
    listener.onViewZoomChanged(zoom)
  }

  private fun resetViewZoom() = applyViewZoom(viewZoom.reset())

  private var cameraProvider: ProcessCameraProvider? = null

  // CameraX Extensions manager; null until it loads, and after a failed load.
  // Only a Night request waits for [extensionsSettled] (BindGate). Every other
  // session binds at once and is told the availability afterwards.
  private var extensionsManager: ExtensionsManager? = null
  private var extensionsSettled = false

  // Settles the wait as "unavailable" when the manager never answers.
  private val extensionsTimeout = Runnable {
    if (!extensionsSettled) settleExtensions(null)
  }

  private val nightRequested: Boolean
    get() = fieldCondition == FieldCondition.NIGHT

  // BoundSession keeps all values from one successful bind together.
  private var boundSession: BoundSession? = null

  private val focusActionOwnership = FocusActionOwnership()

  // Setters record that a rebind is needed rather than performing one. The
  // host calls applyPendingConfiguration once after a batch of changes, so
  // two settings changed together cost one session teardown instead of two.
  private var needsRebind = false

  // A rebind is posted rather than run inline, so a second caller arriving
  // before the post runs must not queue a second teardown and bind.
  private var rebindScheduled = false

  var isActive: Boolean = false
    set(value) {
      if (field == value) return
      field = value
      needsRebind = true
    }

  var position: String = "back"
    set(value) {
      val normalized = if (value == "front") "front" else "back"
      if (field == normalized) return
      field = normalized
      needsRebind = true
    }

  var maxDetail: Boolean = true
    set(value) {
      if (field == value) return
      field = value
      needsRebind = true
    }

  var motionPriority: Boolean = true
    set(value) {
      if (field == value) return
      field = value
      needsRebind = true
    }

  /**
   * A FieldCondition, or null. When set, its field capture config builds the
   * ImageCapture use case in place of the capture tuning. maxDetail and
   * motionPriority still decide the session's frame-rate range, so the preview
   * is the same either way. That range also bounds the still's exposure; see
   * the FieldCondition class note.
   */
  var fieldCondition: FieldCondition? = null
    set(value) {
      if (field == value) return
      field = value
      needsRebind = true
    }

  var disableLowLightBoost: Boolean = false
    set(value) {
      if (field == value) return
      field = value
    }

  var subjectMetering: Boolean = false
    set(value) {
      if (field == value) return
      field = value
      if (!value) cancelSubjectFocus("subject_metering_disabled")
    }

  var pinchZoom: Boolean = false
    set(value) {
      if (field == value) return
      field = value
      previewView.implementationMode = if (value) {
        PreviewView.ImplementationMode.COMPATIBLE
      } else {
        PreviewView.ImplementationMode.PERFORMANCE
      }
      if (!value) resetViewZoom()
      needsRebind = true
    }

  /** Off by default, so a normal run reports nothing through onDiagnostic. */
  var diagnostics: Boolean = false

  private val tuning: CaptureTuning
    get() = CaptureTuning.of(maxDetail, motionPriority)

  /**
   * How many times this controller has bound a session. A cold mount should
   * report 1, and a batch that changes several tuning settings at once should
   * add exactly 1 more — which is the whole point of the deferred rebind.
   */
  private var bindCount = 0

  // Profiling is on only when the build is profileable (see
  // plugins/withProfileable.js), so production builds skip every trace section
  // and timing log below.
  private val profiling =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && context.applicationInfo.isProfileableByShell

  // Async sections need a cookie that tells two mounted cameras apart.
  private val traceCookie = System.identityHashCode(this)
  private val captureCookies = AtomicInteger()

  // Set at bind and cleared by the first preview frame, which arrives on
  // CameraX's camera thread rather than the main thread.
  private val awaitingFirstFrame = AtomicBoolean(false)

  // Read and written only on CameraX's camera thread.
  private var lastFrameNs = 0L

  /**
   * Called once per completed preview frame. It closes the bind-to-first-frame
   * section and then records each frame interval as a Perfetto counter. The
   * per-frame logcat line is only written with diagnostics on, because logging
   * at the preview rate would itself show up in the benchmark.
   */
  private val frameCallback = object : CameraCaptureSession.CaptureCallback() {
    override fun onCaptureCompleted(
      session: CameraCaptureSession,
      request: CaptureRequest,
      result: TotalCaptureResult
    ) {
      val now = System.nanoTime()
      if (awaitingFirstFrame.compareAndSet(true, false)) {
        Trace.endAsyncSection(SECTION_FIRST_FRAME, traceCookie)
        Log.i(PERF_TAG, "first_preview_frame since_process_start_ms=${msSinceProcessStart()}")
        lastFrameNs = now
        return
      }
      val intervalUs = (now - lastFrameNs) / 1_000
      lastFrameNs = now
      Trace.setCounter(COUNTER_FRAME_INTERVAL, intervalUs.toInt())
      if (diagnostics) Log.d(PERF_TAG, "frame_interval_us=$intervalUs")
    }
  }

  /** Closes the first-frame section when the session ends before a frame. */
  private fun abandonFirstFrameSection() {
    if (awaitingFirstFrame.compareAndSet(true, false)) {
      Trace.endAsyncSection(SECTION_FIRST_FRAME, traceCookie)
    }
  }

  private fun beginSection(name: String, cookie: Int) {
    if (profiling) Trace.beginAsyncSection(name, cookie)
  }

  private fun endSection(name: String, cookie: Int) {
    if (profiling) Trace.endAsyncSection(name, cookie)
  }

  private inline fun <T> traced(name: String, block: () -> T): T =
    if (profiling) trace(name, block) else block()

  private fun perfLog(message: String) {
    if (profiling) Log.i(PERF_TAG, message)
  }

  private fun diagnostic(event: String, fields: Map<String, Any> = emptyMap()) {
    if (!diagnostics) return
    listener.onDiagnostic(mapOf("event" to event) + fields)
  }

  // Posting through the preview keeps the old view's ordering: View.post on a
  // view that is not yet attached queues the work until it attaches.
  private fun post(action: Runnable) = previewView.post(action)
  private fun postDelayed(action: Runnable, delayMs: Long) = previewView.postDelayed(action, delayMs)
  private fun removeCallbacks(action: Runnable) = previewView.removeCallbacks(action)

  init {
    beginSection(SECTION_PROVIDER, traceCookie)
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      endSection(SECTION_PROVIDER, traceCookie)
      try {
        val provider = future.get()
        cameraProvider = provider
        loadExtensions(provider)
        // The provider arrives on its own schedule, so it may land before or
        // after the host's first configuration batch. Raise the pending rebind
        // and go through applyPendingConfiguration rather than binding here:
        // binding directly was a second path to the first session, and a cold
        // mount bound twice -- bind 1 lived 3 ms before the prop path tore it
        // down and bound again.
        needsRebind = true
        applyPendingConfiguration()
      } catch (error: Throwable) {
        listener.onError(error.message ?: error.toString())
      }
    }, ContextCompat.getMainExecutor(context))
  }

  /**
   * Loads the CameraX Extensions manager. A failed load leaves Night
   * unavailable (the NIGHT condition then falls back to LOW_LIGHT) and must
   * not stop the camera binding.
   */
  private fun loadExtensions(provider: ProcessCameraProvider) {
    val future = try {
      ExtensionsManager.getInstanceAsync(context, provider)
    } catch (error: Throwable) {
      // Settled, with no manager. The caller goes on to bind.
      Log.w(PERF_TAG, "CameraX extensions failed to start: ${error.message}")
      extensionsSettled = true
      return
    }
    postDelayed(extensionsTimeout, BindGate.EXTENSIONS_WAIT_MS)
    future.addListener({
      val manager = try {
        future.get()
      } catch (error: Throwable) {
        Log.w(PERF_TAG, "CameraX extensions unavailable: ${error.message}")
        null
      }
      settleExtensions(manager)
    }, ContextCompat.getMainExecutor(context))
  }

  /**
   * The extensions manager answered, failed or timed out. A manager that
   * arrives after the timeout is still kept. A Night request rebinds, because
   * Night may now run; any other request keeps its session and only hears the
   * updated availability.
   */
  private fun settleExtensions(manager: ExtensionsManager?) {
    removeCallbacks(extensionsTimeout)
    if (manager != null) extensionsManager = manager
    extensionsSettled = true
    if (BindGate.rebindsWhenExtensionsSettle(nightRequested)) {
      needsRebind = true
      applyPendingConfiguration()
    } else {
      reportAvailability()
    }
  }

  /** The Night extension for this lens, or null when it is missing or the query fails. */
  private fun nightManagerFor(selector: CameraSelector): ExtensionsManager? =
    extensionsManager?.takeIf { it.isExtensionAvailable(selector, ExtensionMode.NIGHT) }

  private fun plainSelector(): CameraSelector = CameraSelector.Builder()
    .requireLensFacing(
      if (position == "front") CameraSelector.LENS_FACING_FRONT else CameraSelector.LENS_FACING_BACK
    )
    .build()

  private fun reportAvailability() {
    val nightAvailable = try {
      nightManagerFor(plainSelector()) != null
    } catch (error: Throwable) {
      false
    }
    listener.onAvailableFieldConditions(FieldCondition.availableTelemetryNames(nightAvailable))
  }

  /**
   * Applies whatever the last batch of setters changed, as one session
   * operation. Called by the host after a batch and by the camera-provider
   * listener, which is why the rebind is scheduled at most once: both callers
   * can arrive in either order, and each one alone must still bind.
   */
  fun applyPendingConfiguration() {
    if (!needsRebind) return
    // Stays pending: the provider listener and settleExtensions raise it again.
    if (!canBindNow()) return
    needsRebind = false
    if (!isActive) {
      unbindCamera()
      return
    }
    if (rebindScheduled) return
    rebindScheduled = true
    post {
      rebindScheduled = false
      unbindCamera()
      bindCamera()
    }
  }

  /** The one bind gate, shared by applyPendingConfiguration and bindCamera. */
  private fun canBindNow(): Boolean =
    BindGate.shouldBindNow(cameraProvider != null, extensionsSettled, nightRequested)

  /** Ends the session. Call when the host leaves the screen for good. */
  fun release() {
    removeCallbacks(extensionsTimeout)
    unbindCamera()
  }

  private fun buildImageCapture(tuning: CaptureTuning): ImageCapture {
    val builder = ImageCapture.Builder()

    if (tuning.prefersHighestResolution()) {
      val selector = ResolutionSelector.Builder()
        .setAllowedResolutionMode(
          ResolutionSelector.PREFER_HIGHER_RESOLUTION_OVER_CAPTURE_RATE
        )
        .setResolutionStrategy(ResolutionStrategy.HIGHEST_AVAILABLE_STRATEGY)
        .build()
      builder.setResolutionSelector(selector)
    }

    // Label-only audit fix: retain the requested mode and let CameraX apply
    // its own fallback for a resolution configuration that cannot run ZSL.
    builder.setCaptureMode(tuning.captureMode())

    return builder.build()
  }

  /**
   * What the selected camera advertises for a field capture config, read
   * before binding so the use case is built with values the device accepts.
   */
  @OptIn(ExperimentalZeroShutterLag::class)
  private fun readFieldCaptureDevice(
    cameraInfo: CameraInfo,
    nightExtensionAvailable: Boolean
  ): FieldCaptureDevice {
    val characteristics = cameraInfo.cameraCharacteristics
    fun modes(key: CameraCharacteristics.Key<IntArray>): Set<Int> =
      characteristics.get(key)?.toSet().orEmpty()
    return FieldCaptureDevice(
      zslSupported = cameraInfo.isZslSupported,
      outputFormats = ImageCapture.getImageCaptureCapabilities(cameraInfo).supportedOutputFormats,
      noiseReductionModes = modes(
        CameraCharacteristics.NOISE_REDUCTION_AVAILABLE_NOISE_REDUCTION_MODES
      ),
      edgeModes = modes(CameraCharacteristics.EDGE_AVAILABLE_EDGE_MODES),
      hotPixelModes = modes(CameraCharacteristics.HOT_PIXEL_AVAILABLE_HOT_PIXEL_MODES),
      opticalStabilizationModes = modes(
        CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION
      ),
      // Only array sizes the RAW stream offers: a resolution filter that
      // keeps no size fails the bind instead of falling back to JPEG.
      sensorArraySizes = rawSizesAtSensorArray(
        rawSizes = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
          ?.let { map ->
            map.getOutputSizes(ImageFormat.RAW_SENSOR).orEmpty() +
              map.getHighResolutionOutputSizes(ImageFormat.RAW_SENSOR).orEmpty()
          }
          .orEmpty()
          .map { it.width to it.height },
        arraySizes = setOfNotNull(
          characteristics.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE)
            ?.let { it.width to it.height },
          characteristics.get(CameraCharacteristics.SENSOR_INFO_PRE_CORRECTION_ACTIVE_ARRAY_SIZE)
            ?.let { it.width() to it.height() }
        )
      ),
      nightExtensionAvailable = nightExtensionAvailable
    )
  }

  /**
   * The ImageCapture use case for a field capture config. Builder options set
   * the mode, size pool, output format and JPEG quality; the Camera2 keys go
   * through the CameraX 1.7 still-capture interop, so they apply to the still
   * request only and leave the preview's repeating request as it is.
   */
  private fun buildFieldImageCapture(config: FieldCaptureConfig): ImageCapture {
    val builder = ImageCapture.Builder()
      .setCaptureMode(config.captureMode)
      .setOutputFormat(config.outputFormat)
      .setJpegQuality(config.jpegQuality)

    if (config.highResolutionPool || config.writesRaw) {
      val selector = ResolutionSelector.Builder()
      if (config.highResolutionPool) {
        selector
          .setAllowedResolutionMode(
            ResolutionSelector.PREFER_HIGHER_RESOLUTION_OVER_CAPTURE_RATE
          )
          .setResolutionStrategy(ResolutionStrategy.HIGHEST_AVAILABLE_STRATEGY)
      }
      if (config.writesRaw) {
        selector.setResolutionFilter { sizes, _ ->
          keepSensorArraySizes(sizes, config.sensorArraySizes) { it.width to it.height }
        }
      }
      builder.setResolutionSelector(selector.build())
    }

    builder.camera2Interop {
      config.noiseReductionMode?.let {
        setStillCaptureRequestOption(CaptureRequest.NOISE_REDUCTION_MODE, it)
      }
      config.edgeMode?.let { setStillCaptureRequestOption(CaptureRequest.EDGE_MODE, it) }
      config.hotPixelMode?.let {
        setStillCaptureRequestOption(CaptureRequest.HOT_PIXEL_MODE, it)
      }
      config.opticalStabilizationMode?.let {
        setStillCaptureRequestOption(CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, it)
      }
    }

    return builder.build()
  }

  /**
   * CameraX can only report supported frame rate ranges for a SessionConfig, so
   * asking the question costs one config object. When no range is preferred the
   * probe is returned as the real config rather than built a second time.
   *
   * Returns the range it set, or null when CameraX's default applies.
   */
  private fun buildSessionConfig(
    cameraInfo: CameraInfo,
    preview: Preview,
    imageCapture: ImageCapture,
    tuning: CaptureTuning,
    /** Under an extension the pipeline owns the frame rate and drops Camera2 session callbacks. */
    plan: BindPlan
  ): Pair<SessionConfig, Range<Int>?> {
    val builder = SessionConfig.Builder(preview, imageCapture)
    // Profiling only: the repeating (preview) request's callback closes the
    // first-frame section and feeds the frame-interval counter.
    if (profiling && plan.allowProfilingInterop) {
      builder.camera2Interop { repeatingCaptureCallback = frameCallback }
    }
    if (!plan.allowFrameRateRange) return builder.build() to null
    if (!tuning.prefersFrameRateRange() && !cameraInfo.isLowLightBoostSupported) {
      return builder.build() to null
    }

    val probeConfig = builder.build()
    val supportedRanges = cameraInfo.getSupportedFrameRateRanges(probeConfig)
    val preferredRangeBounds = CaptureTuning.selectFrameRateBoundsForLowLightBoost(
      supportedRanges.map { it.lower to it.upper },
      cameraInfo.isLowLightBoostSupported
    ) ?: return probeConfig to null
    val preferredRange = Range(preferredRangeBounds.first, preferredRangeBounds.second)

    builder.setFrameRateRange(preferredRange)
    return builder.build() to preferredRange
  }

  @OptIn(ExperimentalCamera2Interop::class, ExperimentalZeroShutterLag::class)
  private fun bindCamera(skipNight: Boolean = false): Unit = traced(SECTION_BIND) {
    // The same gate as applyPendingConfiguration, so no path binds early.
    if (!canBindNow()) {
      needsRebind = true
      return@traced
    }
    val provider = cameraProvider ?: return@traced
    val owner = lifecycleOwner() ?: run {
      listener.onError("Camera activity is not a LifecycleOwner")
      return@traced
    }

    val startedAt = System.currentTimeMillis()
    var nightAttempted = false
    try {
      val activeTuning = tuning
      val selector = plainSelector()

      val preview = Preview.Builder()
        .build()
        .also { it.surfaceProvider = previewView.surfaceProvider }
      val cameraInfo = provider.getCameraInfo(selector)
      // Asked of the plain selector: availability is per lens facing. One
      // local manager serves both the availability check and the bind
      // selector. [skipNight] is the retry after a Night bind failed.
      val nightManager = if (skipNight) null else nightManagerFor(selector)
      val nightAvailable = nightManager != null
      val fieldConfig = fieldCondition?.resolve(
        readFieldCaptureDevice(cameraInfo, nightAvailable)
      )
      val plan = BindPlan.of(fieldConfig)
      nightAttempted = plan.retriesAsLowLightAfterFailure
      // The extension-enabled selector is what makes the session run Night.
      val bindSelector = if (plan.useExtensionSelector) {
        checkNotNull(nightManager) { "Night resolved without an extensions manager" }
          .getExtensionEnabledCameraSelector(selector, ExtensionMode.NIGHT)
      } else {
        selector
      }
      val imageCapture = if (fieldConfig != null) {
        buildFieldImageCapture(fieldConfig)
      } else {
        buildImageCapture(activeTuning)
      }
      val (sessionConfig, frameRateRange) = buildSessionConfig(
        cameraInfo,
        preview,
        imageCapture,
        activeTuning,
        plan
      )

      // Raised before the bind, so a frame that lands as soon as the session
      // starts still closes the section. A Night session has no frame callback.
      val tracesFirstFrame = profiling && plan.allowProfilingInterop
      awaitingFirstFrame.set(tracesFirstFrame)
      if (tracesFirstFrame) beginSection(SECTION_FIRST_FRAME, traceCookie)
      val boundCamera = provider.bindToLifecycle(
        owner,
        bindSelector,
        sessionConfig
      )

      val session = BoundSession(
        sessionConfig = sessionConfig,
        imageCapture = imageCapture,
        camera = boundCamera,
        tuning = activeTuning,
        zslSupported = boundCamera.cameraInfo.isZslSupported,
        fieldConfig = fieldConfig,
        frameRateRange = frameRateRange,
        cameraId = cameraInfo.cameraId,
        zslDisabledByConfig =
          (fieldConfig?.captureMode ?: activeTuning.captureMode()) ==
            ImageCapture.CAPTURE_MODE_ZERO_SHUTTER_LAG &&
            (fieldConfig?.highResolutionPool ?: activeTuning.prefersHighestResolution())
      )
      boundSession = session
      // The bind held; a later throw (say, in a host callback) is not a failed Night bind.
      nightAttempted = false
      // Low-light boost is a preview feature the extension pipeline does not
      // combine with, so Night leaves it alone.
      if (plan.allowLowLightBoost) enableLowLightBoostIfSupported(boundCamera, frameRateRange)
      // requestedCaptureTuning names the settings that asked; captureMode names the mode
      // CameraX runs. Flash is set per capture, so this assumes flash off and
      // each capture reports its own mode.
      val readyCaptureMode = CaptureTuning.captureModeName(
        session.runningCaptureMode(ImageCapture.FLASH_MODE_OFF)
      )
      val readyFields = mutableMapOf<String, Any>(
        "requestedCaptureTuning" to activeTuning.telemetryName,
        "captureMode" to readyCaptureMode,
        "zslDisabledByConfig" to session.zslDisabledByConfig
      )
      // Always sent, so a mode selector can hide what this camera cannot run.
      readyFields["availableFieldConditions"] =
        FieldCondition.availableTelemetryNames(nightAvailable)
      if (fieldConfig != null) {
        readyFields["fieldCondition"] = fieldConfig.condition.telemetryName
        fieldConfig.requestedConditionAfterFallback?.let {
          readyFields["requestedFieldCondition"] = it
        }
        readyFields["outputFormat"] = FieldCaptureConfig.outputFormatName(fieldConfig.outputFormat)
      }
      listener.onReady(readyFields)

      bindCount += 1
      diagnostic(
        "session_bound",
        mapOf(
          "bind_count" to bindCount,
          "requested_capture_tuning" to activeTuning.telemetryName,
          "capture_mode" to readyCaptureMode,
          "zsl_supported" to session.zslSupported,
          "zsl_disabled_by_config" to session.zslDisabledByConfig,
          "camera_id" to session.cameraId,
          "camera_position" to position,
          "max_detail" to maxDetail,
          "motion_priority" to motionPriority,
          "night_extension_available" to nightAvailable,
          "low_light_boost_disabled" to false,
          "low_light_boost_supported" to boundCamera.cameraInfo.isLowLightBoostSupported,
          "bind_duration_ms" to (System.currentTimeMillis() - startedAt)
        ) + (fieldConfig?.diagnosticFields() ?: mapOf("field_condition" to "none"))
      )
    } catch (error: Throwable) {
      abandonFirstFrameSection()
      val message = error.message ?: error.toString()
      diagnostic(
        "session_bind_failed",
        mapOf(
          "message" to message,
          "camera_position" to position,
          "night_attempted" to nightAttempted,
          "bind_duration_ms" to (System.currentTimeMillis() - startedAt)
        )
      )
      if (nightAttempted) {
        // Retried once, as plain LOW_LIGHT: the ready event and the photo
        // settings then name Night as the requested condition.
        bindCamera(skipNight = true)
        return@traced
      }
      listener.onError(message)
      // The host may be waiting on availability to build its selector.
      reportAvailability()
    }
  }

  private fun unbindCamera() = traced(SECTION_UNBIND) {
    val provider = cameraProvider ?: return@traced
    abandonFirstFrameSection()
    val session = boundSession
    session?.let { provider.unbind(it.sessionConfig) }
    boundSession = null
    // CameraX zoom resets when the camera closes; the view zoom does the same,
    // so a new session never starts zoomed.
    resetViewZoom()
    focusActionOwnership.invalidateAll()
    if (session != null) {
      diagnostic("session_unbound", mapOf("bind_count" to bindCount))
    }
  }

  /**
   * Use this function after binding a supported CameraX camera to request
   * automatic low-light boost and report incompatible active configurations
   * through diagnostics.
   *
   * Low-light boost is a preview feature, not a still-capture mode. CameraX
   * documents it for the preview, video and image-analysis streams, keeps it
   * on the preview while an ImageCapture capture runs, and turns it off when
   * the session's frame rate exceeds 30 FPS (enableLowLightBoostAsync
   * reference). In dim scenes it may drop those streams to 10 FPS and raise
   * sensor gain (CONTROL_AE_MODE_ON_LOW_LIGHT_BOOST_BRIGHTNESS_PRIORITY), so a
   * moving animal smears on screen. No source says whether a still taken
   * while it is active inherits that exposure: compare the photo's EXIF
   * exposure time with it on and off on a device.
   *
   * The compatibility setting is ignored: supported devices always request
   * automatic boost, while CameraX reports any incompatible active config via
   * the returned future.
   */
  private fun enableLowLightBoostIfSupported(
    boundCamera: Camera,
    frameRateRange: Range<Int>?
  ) {
    if (!boundCamera.cameraInfo.isLowLightBoostSupported) return
    val future = try {
      boundCamera.cameraControl.enableLowLightBoostAsync(true)
    } catch (error: Throwable) {
      diagnostic(
        "low_light_boost_enable_failed",
        mapOf(
          "frame_rate_range" to (frameRateRange?.let { "${it.lower}-${it.upper}" } ?: "default"),
          "message" to (error.message ?: error.toString())
        )
      )
      return
    }
    future.addListener({
      try {
        future.get()
        diagnostic(
          "low_light_boost_enabled",
          mapOf(
            "frame_rate_range" to
              (frameRateRange?.let { "${it.lower}-${it.upper}" } ?: "default")
          )
        )
      } catch (error: Throwable) {
        diagnostic(
          "low_light_boost_enable_failed",
          mapOf(
            "frame_rate_range" to
              (frameRateRange?.let { "${it.lower}-${it.upper}" } ?: "default"),
            "message" to (error.message ?: error.toString())
          )
        )
      }
    }, ContextCompat.getMainExecutor(context))
  }

  /**
   * Use this function to cancel a subject-owned focus action without touching
   * a tap-owned action. CameraX cancels the active action, while ownership
   * invalidates any completion callback that is already queued.
   */
  private fun cancelSubjectFocus(reason: String) {
    if (focusActionOwnership.cancelIfOwned(FocusActionOwner.SUBJECT) == null) return
    boundSession?.camera?.cameraControl?.cancelFocusAndMetering()
    diagnostic(
      "focus_cancelled",
      mapOf("owner" to "subject", "reason" to reason)
    )
  }

  /**
   * Takes one photo. [flashMode] is "on", "auto" or anything else for off.
   * The callback is called exactly once, on the main thread.
   */
  fun capture(flashMode: String, callback: CaptureResultCallback) {
    // The section starts here so the trace shows the whole wait from the
    // host's call to the saved file.
    val captureCookie = captureCookies.incrementAndGet()
    val calledAtNs = System.nanoTime()
    beginSection(SECTION_CAPTURE, captureCookie)

    // Keep the existing post so a capture remains ordered behind a queued rebind.
    post {
      // One snapshot keeps all capture metadata tied to the same bound session.
      val session = boundSession ?: run {
        endSection(SECTION_CAPTURE, captureCookie)
        callback.onFailed(CaptureErrorCodes.NOT_READY, "Camera is not ready", null)
        return@post
      }
      val imageCapture = session.imageCapture

      // Night forces flash off: a flash would defeat its multi-frame fusion.
      imageCapture.flashMode = BindPlan.of(session.fieldConfig).flashMode(flashMode)
      val requestedTuning = session.tuning
      val runningMode = session.runningCaptureMode(imageCapture.flashMode)
      val captureMode = CaptureTuning.captureModeName(runningMode)
      val settings = CaptureSettings.of(
        tuning = requestedTuning,
        fieldConfig = session.fieldConfig,
        captureMode = runningMode,
        jpegQuality = imageCapture.jpegQuality,
        frameRateRange = session.frameRateRange?.let { "${it.lower}-${it.upper}" },
        zslDisabledByConfig = session.zslDisabledByConfig,
        cameraId = session.cameraId,
        flashMode = BindPlan.flashModeName(imageCapture.flashMode)
      )

      jpegDirectory.mkdirs()
      val outputFile = File(jpegDirectory, "${UUID.randomUUID()}.jpg")
      val outputOptions = ImageCapture.OutputFileOptions.Builder(outputFile).build()
      val requestedAt = System.currentTimeMillis()

      if (session.fieldConfig?.writesRaw == true) {
        takeRawAndJpeg(
          imageCapture,
          outputFile,
          createRawSidecarFile(),
          callback,
          requestedAt,
          requestedTuning,
          captureMode,
          settings,
          captureCookie,
          calledAtNs
        )
        return@post
      }

      imageCapture.takePicture(
        outputOptions,
        ContextCompat.getMainExecutor(context),
        object : ImageCapture.OnImageSavedCallback {
          override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
            traced(SECTION_RESOLVE) {
              resolveWithFileDimensions(
                outputFile,
                callback,
                requestedAt,
                requestedTuning,
                captureMode,
                settings,
                deliveredFormat = "jpeg"
              )
            }
            endSection(SECTION_CAPTURE, captureCookie)
            perfLog(
              "capture_saved call_to_saved_ms=${(System.nanoTime() - calledAtNs) / 1_000_000}" +
                " since_process_start_ms=${msSinceProcessStart()}"
            )
          }

          override fun onError(exception: ImageCaptureException) {
            endSection(SECTION_CAPTURE, captureCookie)
            callback.onFailed(CaptureErrorCodes.CAPTURE_FAILED, exception.message, exception)
            diagnostic(
              "capture_failed",
              mapOf(
                "message" to (exception.message ?: exception.toString()),
                "image_capture_error_code" to exception.imageCaptureError,
                "elapsed_ms" to (System.currentTimeMillis() - requestedAt)
              )
            )
          }
        }
      )
    }
  }

  /**
   * A new, empty file for a capture's DNG, in [rawDirectory]. By default that
   * is a sidecar folder of the app's cache directory. The cache directory is
   * the OS's temporary area: Android deletes its files when the device runs
   * short of space, and Settings clears it with "Clear cache". createTempFile
   * names the file uniquely, so two captures never share one. The host
   * deletes it once the photo is sent, saved or discarded.
   */
  private fun createRawSidecarFile(): File {
    rawDirectory.mkdirs()
    return File.createTempFile("raw-", ".dng", rawDirectory)
  }

  /**
   * RAW+JPEG capture. CameraX reports each file separately, in no set order;
   * RawJpegSettlement decides when the photo is known. The callback receives
   * the JPEG as the photo and the DNG as its rawFile when both saved, or the
   * JPEG alone when only the DNG failed. It fails only when the JPEG failed
   * or the whole request did.
   *
   * A file that lands after the capture settled is not part of the result,
   * so it is deleted on arrival rather than left in the cache.
   */
  private fun takeRawAndJpeg(
    imageCapture: ImageCapture,
    jpegFile: File,
    rawFile: File,
    callback: CaptureResultCallback,
    requestedAt: Long,
    requestedTuning: CaptureTuning,
    captureMode: String,
    settings: Map<String, String>,
    captureCookie: Int,
    calledAtNs: Long
  ) {
    // Callbacks and the timeout run on the main thread, so the settlement
    // needs no synchronisation.
    val settlement = RawJpegSettlement()
    var lastError: ImageCaptureException? = null
    var timeout: Runnable? = null

    fun settle(outcome: RawJpegSettlement.Outcome) {
      timeout?.let(::removeCallbacks)
      when (outcome) {
        is RawJpegSettlement.Outcome.Photo -> {
          if (!outcome.rawKept) rawFile.delete()
          val rawSidecar = if (outcome.rawKept) rawFile else null
          traced(SECTION_RESOLVE) {
            resolveWithFileDimensions(
              jpegFile,
              callback,
              requestedAt,
              requestedTuning,
              captureMode,
              settings,
              rawSidecar,
              deliveredFormat = outcome.deliveredFormat
            )
          }
          endSection(SECTION_CAPTURE, captureCookie)
          perfLog(
            "capture_saved raw=${rawSidecar != null}" +
              " call_to_saved_ms=${(System.nanoTime() - calledAtNs) / 1_000_000}" +
              " since_process_start_ms=${msSinceProcessStart()}"
          )
        }
        RawJpegSettlement.Outcome.Failed -> {
          jpegFile.delete()
          rawFile.delete()
          endSection(SECTION_CAPTURE, captureCookie)
          val error = lastError
          callback.onFailed(
            CaptureErrorCodes.CAPTURE_FAILED,
            error?.message ?: "RAW+JPEG capture reported no JPEG",
            error
          )
        }
      }
    }

    /** Use this function when one RAW/JPEG callback arrives without settling the pair. */
    fun armTimeoutIfNeeded() {
      if (!settlement.awaitingOtherFile || timeout != null) return
      val waitOut = Runnable { settlement.onTimeout()?.let(::settle) }
      timeout = waitOut
      postDelayed(waitOut, RawJpegSettlement.PER_FILE_WAIT_MS)
    }

    imageCapture.takePicture(
      ImageCapture.OutputFileOptions.Builder(rawFile).build(),
      ImageCapture.OutputFileOptions.Builder(jpegFile).build(),
      ContextCompat.getMainExecutor(context),
      object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
          val isRaw = outputFileResults.imageFormat == ImageFormat.RAW_SENSOR
          if (settlement.outcome != null) {
            (if (isRaw) rawFile else jpegFile).delete()
            return
          }
          settlement.onSaved(isRaw)?.let(::settle) ?: armTimeoutIfNeeded()
        }

        override fun onError(exception: ImageCaptureException) {
          if (settlement.outcome != null) return
          lastError = exception
          diagnostic(
            "capture_failed",
            mapOf(
              "message" to (exception.message ?: exception.toString()),
              "image_capture_error_code" to exception.imageCaptureError,
              "output_format" to "raw_jpeg",
              "whole_request" to
                (exception.imageCaptureError in RawJpegSettlement.WHOLE_REQUEST_ERRORS),
              "elapsed_ms" to (System.currentTimeMillis() - requestedAt)
            )
          )
          val outcome = settlement.onError(exception.imageCaptureError)
          if (outcome != null) {
            settle(outcome)
          } else {
            armTimeoutIfNeeded()
          }
        }
      }
    )
  }

  /**
   * Reads the dimensions from the file that was just written, rather than from
   * imageCapture.resolutionInfo. resolutionInfo is null until the use case
   * attaches, which includes the window after any rebind, and the previous
   * fallback reported a photo of size 0x0 all the way to the upload.
   *
   * The stored pixels are unrotated, so the EXIF orientation decides whether
   * the axes are swapped for a consumer that honours it.
   *
   * settings is what CaptureSettings reported for this capture; it travels
   * with the photo into its metadata. rawFile is the DNG a RAW+JPEG capture
   * wrote beside the JPEG, if any.
   */
  private fun resolveWithFileDimensions(
    outputFile: File,
    callback: CaptureResultCallback,
    requestedAt: Long,
    requestedTuning: CaptureTuning,
    captureMode: String,
    settings: Map<String, String>,
    rawFile: File? = null,
    deliveredFormat: String
  ) {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(outputFile.absolutePath, bounds)

    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
      // No photo reaches the host, so nothing else would delete the DNG.
      rawFile?.delete()
      callback.onFailed(
        CaptureErrorCodes.NO_DIMENSIONS,
        "Saved capture reported no dimensions",
        null
      )
      diagnostic(
        "capture_no_dimensions",
        mapOf("elapsed_ms" to (System.currentTimeMillis() - requestedAt))
      )
      return
    }

    var exifOrientation = ExifInterface.ORIENTATION_UNDEFINED
    try {
      exifOrientation = ExifInterface(outputFile.absolutePath).getAttributeInt(
        ExifInterface.TAG_ORIENTATION,
        ExifInterface.ORIENTATION_NORMAL
      )
    } catch (error: Throwable) {
      // An unreadable EXIF block is not a reason to fail the capture; the
      // unrotated bounds are still usable.
      exifOrientation = ExifInterface.ORIENTATION_UNDEFINED
    }
    val dimensions = PhotoDimensions.of(bounds.outWidth, bounds.outHeight, exifOrientation)

    val captureSettings = settings + mapOf(
      "delivered_format" to deliveredFormat,
      "output_width" to dimensions.width.toString(),
      "output_height" to dimensions.height.toString()
    )
    callback.onCaptured(
      CapturedPhoto(
        jpegFile = outputFile,
        rawFile = rawFile,
        width = dimensions.width,
        height = dimensions.height,
        captureMode = captureMode,
        captureSettings = captureSettings
      )
    )

    // Both the stored and the reported axes, so the EXIF swap can be checked
    // against a real portrait capture instead of inferred from the photo.
    diagnostic(
      "capture_saved",
      mapOf(
        "stored_width" to bounds.outWidth,
        "stored_height" to bounds.outHeight,
        "reported_width" to dimensions.width,
        "reported_height" to dimensions.height,
        "exif_orientation" to exifOrientation,
        "axes_swapped" to dimensions.axesSwapped,
        "file_bytes" to outputFile.length(),
        "camera_position" to position,
        "requested_capture_tuning" to requestedTuning.telemetryName,
        "capture_mode" to captureMode,
        "zsl_disabled_by_config" to (settings["zsl_disabled_by_config"] ?: "false"),
        "delivered_format" to deliveredFormat,
        "camera_id" to (settings["camera_id"] ?: "unknown"),
        "field_condition" to (settings["field_condition"] ?: "none"),
        "raw_file_bytes" to (rawFile?.length() ?: -1L),
        "elapsed_ms" to (System.currentTimeMillis() - requestedAt)
      )
    )
  }

  /**
   * A tap, in fractions of the view. Undoes the view zoom, so a zoomed preview
   * focuses what is under the finger and not the point that was there at 1x.
   */
  fun focus(normalizedX: Double, normalizedY: Double): Boolean {
    val zoom = viewZoom
    return focusPreviewPoint(
      zoom.previewFraction(normalizedX.toFloat()).toDouble(),
      zoom.previewFraction(normalizedY.toFloat()).toDouble(),
      normalizedX,
      normalizedY,
      FocusActionOwner.TAP
    )
  }

  /**
   * A point already in the preview, which a view zoom does not move. The
   * requested point is what the caller asked for, and is what is checked and
   * reported; for a tap it differs from the preview point while zoomed.
   */
  private fun focusPreviewPoint(
    previewX: Double,
    previewY: Double,
    requestedX: Double = previewX,
    requestedY: Double = previewY,
    owner: FocusActionOwner
  ): Boolean {
    // Reported whether or not it is applied: a tap that arrives but is refused
    // looks identical on screen to a tap that never arrived.
    fun report(accepted: Boolean, reason: String) {
      diagnostic(
        "focus_requested",
        mapOf(
          "accepted" to accepted,
          "reason" to reason,
          "normalized_x" to requestedX,
          "normalized_y" to requestedY,
          "subject_metering" to subjectMetering,
          "camera_position" to position
        )
      )
    }

    if (requestedX !in 0.0..1.0 || requestedY !in 0.0..1.0) {
      report(false, "out_of_bounds")
      return false
    }
    val boundCamera = boundSession?.camera ?: run {
      report(false, "no_bound_camera")
      return false
    }
    if (previewView.width <= 0 || previewView.height <= 0) {
      report(false, "preview_not_measured")
      return false
    }

    val point = previewView.meteringPointFactory.createPoint(
      (previewX.coerceIn(0.0, 1.0) * previewView.width).toFloat(),
      (previewY.coerceIn(0.0, 1.0) * previewView.height).toFloat()
    )
    val token = focusActionOwnership.begin(owner)
    // CameraX's default auto-cancel duration is 5 seconds; retain that tap
    // default so this action does not leave 3A locked indefinitely.
    val action = FocusMeteringAction.Builder(
      point,
      FocusMeteringAction.FLAG_AF or FocusMeteringAction.FLAG_AE
    ).setAutoCancelDuration(5, java.util.concurrent.TimeUnit.SECONDS).build()
    val future = try {
      boundCamera.cameraControl.startFocusAndMetering(action)
    } catch (error: Throwable) {
      focusActionOwnership.cancelIfOwned(owner)
      diagnostic(
        "focus_completed",
        mapOf(
          "owner" to owner.name.lowercase(Locale.US),
          "success" to false,
          "reason" to "start_failed",
          "message" to (error.message ?: error.toString())
        )
      )
      report(false, "start_failed")
      return false
    }
    future.addListener({
      if (!focusActionOwnership.isCurrent(token)) return@addListener
      val success = try {
        future.get().isFocusSuccessful
      } catch (error: Throwable) {
        false
      }
      if (!focusActionOwnership.markCompletionReported(token)) return@addListener
      diagnostic(
        "focus_completed",
        mapOf(
          "owner" to owner.name.lowercase(Locale.US),
          "success" to success,
          "reason" to if (success) "focused" else "not_focused"
        )
      )
    }, ContextCompat.getMainExecutor(context))
    report(true, "started")
    return true
  }

  /**
   * Meters on the centre of a subject region, such as a detected animal.
   * null clears any subject-owned focus. Ignored while subjectMetering is off.
   */
  fun setSubjectRegion(region: SubjectRegion?): Boolean {
    if (region == null) {
      cancelSubjectFocus("subject_region_cleared")
    }
    if (!subjectMetering || region == null) {
      // Without this, a run with subject metering off is silent and looks the
      // same as a request that never reached the controller at all.
      diagnostic(
        "subject_region_ignored",
        mapOf(
          "subject_metering" to subjectMetering,
          "region_present" to (region != null)
        )
      )
      return false
    }
    return focusPreviewPoint(
      region.x + region.width / 2.0,
      region.y + region.height / 2.0,
      owner = FocusActionOwner.SUBJECT
    )
  }

  companion object {
    /** Margin of the zoom label from the preview's left edge, in dp. */
    const val ZOOM_LABEL_MARGIN_DP = 16
  }
}

private const val ZOOM_LABEL_PADDING_DP = 6
private const val ZOOM_LABEL_RADIUS_DP = 16
private const val ZOOM_LABEL_TEXT_SP = 14f
private const val ZOOM_LABEL_BACKGROUND = 0x99000000.toInt()

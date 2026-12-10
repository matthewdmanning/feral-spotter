package feralspotter.camera.app

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import feralspotter.camera.core.CameraSessionController

/** The app's root: the permission gate, then the camera or the review screen. */
@Composable
fun FeralCameraApp(viewModel: CameraViewModel, controller: CameraSessionController) {
  MaterialTheme(colorScheme = darkColorScheme()) {
    Surface(modifier = Modifier.fillMaxSize()) {
      val context = LocalContext.current
      var cameraGranted by remember { mutableStateOf(hasPermission(context, Manifest.permission.CAMERA)) }
      var storageGranted by remember {
        mutableStateOf(
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ||
            hasPermission(context, Manifest.permission.WRITE_EXTERNAL_STORAGE)
        )
      }
      var askedOnce by rememberSaveable { mutableStateOf(false) }
      val cameraPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
      ) { granted ->
        cameraGranted = granted
        askedOnce = true
      }
      // A grant made in system settings arrives without a launcher callback,
      // so check again each time the app returns to the foreground.
      LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        cameraGranted = hasPermission(context, Manifest.permission.CAMERA)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
          storageGranted = hasPermission(context, Manifest.permission.WRITE_EXTERNAL_STORAGE)
        }
      }

      if (!cameraGranted) {
        LaunchedEffect(Unit) {
          if (!askedOnce) cameraPermission.launch(Manifest.permission.CAMERA)
        }
        PermissionScreen(
          showSettingsLink = askedOnce,
          onRequest = { cameraPermission.launch(Manifest.permission.CAMERA) }
        )
        return@Surface
      }

      val state by viewModel.state.collectAsStateWithLifecycle()

      // One batch per change: the controller rebinds at most once for it. The
      // session ends while the review screen is up, which frees the camera.
      val active = state.screen == Screen.Camera
      LaunchedEffect(state.settings, active) {
        state.settings.applyTo(controller, active)
      }

      when (val screen = state.screen) {
        Screen.Camera -> CameraScreen(state = state, viewModel = viewModel, controller = controller)
        is Screen.Review -> {
          BackHandler { viewModel.backToCamera() }
          ReviewScreen(
            review = screen,
            onSave = { viewModel.save() },
            onShare = {
              PhotoSharer.share(context, screen.photo, context.getString(R.string.share_chooser))
            },
            onDiscard = { viewModel.discard() },
            onStorageDenied = { viewModel.onStorageDenied() },
            onDone = { viewModel.backToCamera() },
            needsLegacyStoragePermission = !storageGranted
          )
        }
      }
    }
  }
}

@Composable
private fun PermissionScreen(showSettingsLink: Boolean, onRequest: () -> Unit) {
  val context = LocalContext.current
  Box(
    modifier = Modifier
      .fillMaxSize()
      .safeDrawingPadding()
      .verticalScroll(rememberScrollState())
      .padding(24.dp),
    contentAlignment = Alignment.Center
  ) {
    Column(
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
      Text(stringResource(R.string.permission_title), style = MaterialTheme.typography.headlineSmall)
      Text(stringResource(R.string.permission_body), textAlign = TextAlign.Center)
      Button(onClick = onRequest) { Text(stringResource(R.string.permission_grant)) }
      if (showSettingsLink) {
        // After a permanent denial the system no longer shows the prompt.
        TextButton(onClick = { openAppSettings(context) }) {
          Text(stringResource(R.string.permission_settings))
        }
      }
    }
  }
}

fun hasPermission(context: Context, permission: String): Boolean =
  ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

private fun openAppSettings(context: Context) {
  context.startActivity(
    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
  )
}

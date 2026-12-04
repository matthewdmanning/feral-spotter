package feralspotter.camera.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import feralspotter.camera.core.CameraSessionController
import feralspotter.camera.core.CaptureResultCallback
import feralspotter.camera.core.CapturedPhoto
import feralspotter.camera.core.FieldCondition

private val Scrim = Color(0x99000000)

/** The live preview with its controls. */
@Composable
fun CameraScreen(
  state: CameraUiState,
  viewModel: CameraViewModel,
  controller: CameraSessionController
) {
  Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
    AndroidView(
      modifier = Modifier.fillMaxSize(),
      factory = { context -> CameraPreviewContainer(context, controller) }
    )

    Column(modifier = Modifier.fillMaxSize().safeDrawingPadding()) {
      TopBar(state = state, viewModel = viewModel)
      if (state.settings.diagnostics) DiagnosticsOverlay(state.diagnostics)
      state.error?.let { ErrorBanner(it) }
      Box(modifier = Modifier.weight(1f))
      BottomBar(state = state, viewModel = viewModel, controller = controller)
    }
  }

  if (state.settingsOpen) {
    SettingsDialog(
      settings = state.settings,
      onChange = { change -> viewModel.updateSettings(change) },
      onDismiss = { viewModel.setSettingsOpen(false) }
    )
  }
}

@Composable
private fun TopBar(state: CameraUiState, viewModel: CameraViewModel) {
  Row(
    modifier = Modifier.fillMaxWidth().padding(8.dp),
    horizontalArrangement = Arrangement.SpaceBetween,
    verticalAlignment = Alignment.CenterVertically
  ) {
    TextButton(onClick = { viewModel.cycleFlash() }) {
      Text(
        stringResource(
          when (state.settings.flash) {
            Flash.OFF -> R.string.flash_off
            Flash.AUTO -> R.string.flash_auto
            Flash.ON -> R.string.flash_on
          }
        ),
        color = Color.White
      )
    }
    state.settings.fieldCondition?.let {
      Text(it.telemetryName, color = Color.White, modifier = Modifier.background(Scrim).padding(4.dp))
    }
    TextButton(onClick = { viewModel.setSettingsOpen(true) }) {
      Text(stringResource(R.string.settings), color = Color.White)
    }
  }
}

@Composable
private fun BottomBar(
  state: CameraUiState,
  viewModel: CameraViewModel,
  controller: CameraSessionController
) {
  val shutterLabel = stringResource(R.string.shutter)
  Row(
    modifier = Modifier.fillMaxWidth().padding(24.dp),
    horizontalArrangement = Arrangement.SpaceBetween,
    verticalAlignment = Alignment.CenterVertically
  ) {
    TextButton(onClick = { viewModel.flipLens() }, enabled = !state.capturing) {
      Text(stringResource(R.string.switch_lens), color = Color.White)
    }
    Button(
      onClick = {
        if (!viewModel.beginCapture()) return@Button
        controller.capture(
          state.settings.flash.coreName,
          object : CaptureResultCallback {
            override fun onCaptured(photo: CapturedPhoto) = viewModel.onCaptured(photo)

            override fun onFailed(code: String, message: String?, cause: Throwable?) =
              viewModel.onCaptureFailed(message ?: code)
          }
        )
      },
      enabled = state.cameraReady && !state.capturing,
      shape = CircleShape,
      colors = ButtonDefaults.buttonColors(containerColor = Color.White),
      modifier = Modifier.size(76.dp).semantics { contentDescription = shutterLabel }
    ) {}
    // Balances the lens button so the shutter stays centred.
    Box(modifier = Modifier.size(width = 96.dp, height = 1.dp))
  }
}

@Composable
private fun DiagnosticsOverlay(lines: List<String>) {
  Column(
    modifier = Modifier.fillMaxWidth().padding(8.dp).background(Scrim).padding(8.dp)
  ) {
    lines.forEach { Text(it, color = Color.White, fontSize = 11.sp, maxLines = 2) }
  }
}

@Composable
private fun ErrorBanner(message: String) {
  Text(
    message,
    color = MaterialTheme.colorScheme.onErrorContainer,
    modifier = Modifier
      .fillMaxWidth()
      .padding(8.dp)
      .background(MaterialTheme.colorScheme.errorContainer)
      .padding(8.dp)
  )
}

/** Every capture setting the shared core supports. */
@Composable
private fun SettingsDialog(
  settings: CameraSettings,
  onChange: ((CameraSettings) -> CameraSettings) -> Unit,
  onDismiss: () -> Unit
) {
  AlertDialog(
    onDismissRequest = onDismiss,
    confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.done)) } },
    title = { Text(stringResource(R.string.settings)) },
    text = {
      Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
        Text(stringResource(R.string.field_condition), style = MaterialTheme.typography.titleSmall)
        val options = listOf<FieldCondition?>(null) + FieldCondition.entries
        options.forEach { option ->
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .selectable(
                selected = settings.fieldCondition == option,
                role = Role.RadioButton,
                onClick = { onChange { it.copy(fieldCondition = option) } }
              )
              .padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically
          ) {
            RadioButton(selected = settings.fieldCondition == option, onClick = null)
            Text(
              option?.telemetryName ?: stringResource(R.string.field_condition_none),
              modifier = Modifier.padding(start = 8.dp)
            )
          }
        }
        ToggleRow(stringResource(R.string.max_detail), settings.maxDetail) { value ->
          onChange { it.copy(maxDetail = value) }
        }
        ToggleRow(stringResource(R.string.motion_priority), settings.motionPriority) { value ->
          onChange { it.copy(motionPriority = value) }
        }
        ToggleRow(stringResource(R.string.subject_metering), settings.subjectMetering) { value ->
          onChange { it.copy(subjectMetering = value) }
        }
        ToggleRow(stringResource(R.string.diagnostics), settings.diagnostics) { value ->
          onChange { it.copy(diagnostics = value) }
        }
      }
    }
  )
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
  Row(
    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.SpaceBetween
  ) {
    Text(label, modifier = Modifier.weight(1f))
    Switch(checked = checked, onCheckedChange = onCheckedChange)
  }
}

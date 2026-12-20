package feralspotter.camera.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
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
import androidx.compose.ui.text.style.TextAlign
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
      Column(modifier = Modifier.weight(1f).fillMaxWidth()) {
        if (state.settings.diagnostics) {
          DiagnosticsOverlay(
            lines = state.diagnostics,
            modifier = Modifier.weight(1f, fill = false)
          )
        }
        state.error?.let { ErrorBanner(it) }
      }
      BottomBar(state = state, viewModel = viewModel, controller = controller)
    }
  }

  if (state.settingsOpen) {
    SettingsDialog(
      settings = state.settings,
      availableFieldConditions = state.availableFieldConditions,
      onChange = { change -> viewModel.updateSettings(change) },
      onDismiss = { viewModel.setSettingsOpen(false) }
    )
  }
}

// White text on the live preview always sits on a scrim, so it stays legible
// over sky or snow.
@Composable
private fun overlayTextButtonColors() = ButtonDefaults.textButtonColors(
  contentColor = Color.White,
  disabledContentColor = Color.White.copy(alpha = 0.38f)
)

@Composable
private fun TopBar(state: CameraUiState, viewModel: CameraViewModel) {
  Column(modifier = Modifier.fillMaxWidth().background(Scrim).padding(horizontal = 8.dp)) {
    // Two weighted cells: at large font scale each label wraps inside its
    // half instead of pushing the other off screen.
    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
      Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
        TextButton(onClick = { viewModel.cycleFlash() }, colors = overlayTextButtonColors()) {
          Text(stringResource(UserLabels.flash(state.settings.flash)))
        }
      }
      Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
        TextButton(onClick = { viewModel.setSettingsOpen(true) }, colors = overlayTextButtonColors()) {
          Text(stringResource(R.string.settings), textAlign = TextAlign.End)
        }
      }
    }
    state.settings.fieldCondition?.let {
      Text(
        stringResource(UserLabels.fieldCondition(it)),
        color = Color.White,
        modifier = Modifier.padding(start = 12.dp, bottom = 8.dp)
      )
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
    modifier = Modifier.fillMaxWidth().background(Scrim).padding(16.dp),
    verticalAlignment = Alignment.CenterVertically
  ) {
    // Equal weights either side keep the shutter centred at any font scale.
    Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
      TextButton(
        onClick = { viewModel.flipLens() },
        enabled = !state.capturing,
        colors = overlayTextButtonColors()
      ) {
        Text(stringResource(R.string.switch_lens))
      }
    }
    Button(
      onClick = {
        if (!viewModel.beginCapture()) return@Button
        controller.capture(
          state.settings.flash.coreName,
          object : CaptureResultCallback {
            override fun onCaptured(photo: CapturedPhoto) = viewModel.onCaptured(photo)

            override fun onFailed(code: String, message: String?, cause: Throwable?) =
              viewModel.onCaptureFailed(code, message)
          }
        )
      },
      enabled = state.cameraReady && !state.capturing,
      shape = CircleShape,
      colors = ButtonDefaults.buttonColors(containerColor = Color.White),
      modifier = Modifier.size(76.dp).semantics { contentDescription = shutterLabel }
    ) {}
    Box(modifier = Modifier.weight(1f))
  }
}

@Composable
private fun DiagnosticsOverlay(lines: List<String>, modifier: Modifier = Modifier) {
  Column(
    modifier = modifier
      .fillMaxWidth()
      .padding(8.dp)
      .background(Scrim)
      .verticalScroll(rememberScrollState())
      .padding(8.dp)
  ) {
    lines.forEach { Text(it, color = Color.White, fontSize = 11.sp, maxLines = 4) }
  }
}

@Composable
private fun ErrorBanner(error: UserError) {
  Text(
    stringResource(error.message),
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
  /** Null until the core reports it: every condition is then listed. */
  availableFieldConditions: List<String>?,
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
        val options = listOf<FieldCondition?>(null) + FieldCondition.entries.filter {
          availableFieldConditions == null || it.telemetryName in availableFieldConditions
        }
        options.forEach { option ->
          Row(
            modifier = Modifier
              .fillMaxWidth()
              .heightIn(min = 48.dp)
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
              stringResource(UserLabels.fieldCondition(option)),
              modifier = Modifier.padding(start = 8.dp)
            )
          }
        }
        ToggleRow(stringResource(R.string.max_detail), null, settings.maxDetail) { value ->
          onChange { it.copy(maxDetail = value) }
        }
        ToggleRow(stringResource(R.string.motion_priority), null, settings.motionPriority) { value ->
          onChange { it.copy(motionPriority = value) }
        }
        ToggleRow(
          stringResource(R.string.subject_metering),
          stringResource(R.string.subject_metering_hint),
          settings.subjectMetering
        ) { value ->
          onChange { it.copy(subjectMetering = value) }
        }
        ToggleRow(stringResource(R.string.diagnostics), null, settings.diagnostics) { value ->
          onChange { it.copy(diagnostics = value) }
        }
      }
    }
  )
}

/** The whole row is the touch target, not only the switch. */
@Composable
private fun ToggleRow(
  label: String,
  hint: String?,
  checked: Boolean,
  onCheckedChange: (Boolean) -> Unit
) {
  Row(
    modifier = Modifier
      .fillMaxWidth()
      .heightIn(min = 48.dp)
      .toggleable(value = checked, role = Role.Switch, onValueChange = onCheckedChange)
      .padding(vertical = 8.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.SpaceBetween
  ) {
    Column(modifier = Modifier.weight(1f)) {
      Text(label)
      hint?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
    }
    Switch(checked = checked, onCheckedChange = null)
  }
}

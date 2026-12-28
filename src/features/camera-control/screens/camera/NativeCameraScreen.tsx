import {
  permissionOwner,
  recordCameraRequest,
} from '@/src/features/permissions/lib/permissionHistory'
import { cameraCopy, formatCopy } from '@/src/shared/config/text'
import { Text } from '@/src/shared/ui/atoms/Text'
import { NativeIdentificationCameraView } from '@/modules/native-identification-camera'
import { useNativeCameraCapture } from '@/src/features/camera-control/hooks/useNativeCameraCapture'
import * as ImagePicker from 'expo-image-picker'
import { Stack } from 'expo-router'
import { swipeStep } from '@/src/features/camera-control/lib/cameraModes'
import { useCallback, useMemo, useState } from 'react'
import { View, type LayoutChangeEvent } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import {
  CameraFlashOverlay,
  CameraPermissionGate,
  CameraShutterRow,
  CameraThumbnailStrip,
  CameraTopBar,
} from './CameraChrome'
import { CameraModeStrip } from './CameraModeStrip'
import { styles } from './index.styles'

/** Lets a test find the mode-swipe pan (react-native-gesture-handler's jest utils). */
export const MODE_SWIPE_TEST_ID = 'camera-mode-swipe'

export function NativeCameraScreen() {
  const [permission, requestPermission] = ImagePicker.useCameraPermissions()
  const requestCameraAccess = useCallback(async () => {
    const uid = permissionOwner()
    const response = await requestPermission()
    recordCameraRequest(uid, response.granted)
    return response
  }, [requestPermission])
  const {
    cameraRef,
    listRef,
    position,
    capturedPhotos,
    flashMode,
    isTakingPhoto,
    isCameraReady,
    hasCameraError,
    handleCameraReady,
    handleFieldConditions,
    handleCameraZoomChange,
    handleCameraError,
    handleCameraDiagnostic,
    handleCaptureAvailable,
    diagnostics,
    isActive,
    maxDetail,
    motionPriority,
    fieldCondition,
    cameraModes,
    subjectMetering,
    pinchZoom,
    canCapture,
    flashOverlayStyle,
    renderItem,
    keyExtractor,
    handleTakePhoto,
    focus,
    cycleFlash,
    flipCamera,
    handleDone,
    handleClose,
  } = useNativeCameraCapture()

  // The preview fills the screen, so its measured size converts a tap into the
  // normalized coordinates the native view expects. Layout changes are rare, so
  // this is state rather than a ref.
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 })
  const handlePreviewLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    setPreviewSize((current) =>
      current.width === width && current.height === height
        ? current
        : { width, height },
    )
  }, [])

  // `step` keeps its identity across mode updates, so the gesture is not
  // rebuilt (and a drag in progress dropped) by a ready event.
  const stepMode = cameraModes.step

  // Tap to focus, swipe to change mode. The native view's pinch-to-zoom
  // handling must keep working, so the gestures run simultaneously — the same
  // arrangement LegacyCameraScreen uses for tap-to-capture alongside
  // VisionCamera's own zoom gesture. The swipe takes one finger and a mostly
  // horizontal drag, so a pinch (two fingers) never reaches it. Swiping left
  // moves to the next mode, as on the Pixel camera.
  const previewGesture = useMemo(
    () =>
      Gesture.Simultaneous(
        Gesture.Native(),
        Gesture.Pan()
          .withTestId(MODE_SWIPE_TEST_ID)
          .runOnJS(true)
          .maxPointers(1)
          .activeOffsetX([-16, 16])
          .failOffsetY([-16, 16])
          .onEnd((event, success) => {
            // A cancelled drag (a second finger landed) is not a swipe.
            if (!success) return
            const direction = swipeStep(event.translationX)
            if (direction !== null) stepMode(direction)
          }),
        Gesture.Tap()
          .runOnJS(true)
          .onEnd((event) => {
            const { width, height } = previewSize
            if (width <= 0 || height <= 0) return
            void focus({
              x: event.x / width,
              y: event.y / height,
            })
          }),
      ),
    [focus, previewSize, stepMode],
  )

  // Null until the OS reports; asking before then would guess.
  if (permission === null)
    return <Stack.Screen options={{ headerShown: false }} />

  if (!permission.granted)
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <CameraPermissionGate
          askOnOpen={
            permission.status === ImagePicker.PermissionStatus.UNDETERMINED
          }
          canAsk={permission.canAskAgain}
          onRequestPermission={requestCameraAccess}
        />
      </>
    )

  return (
    <View style={styles.root} onLayout={handlePreviewLayout}>
      <Stack.Screen options={{ headerShown: false }} />
      <GestureDetector gesture={previewGesture}>
        <NativeIdentificationCameraView
          ref={cameraRef}
          style={styles.cameraFill}
          isActive={isActive}
          position={position}
          maxDetail={maxDetail}
          motionPriority={motionPriority}
          fieldCondition={fieldCondition}
          subjectMetering={subjectMetering}
          pinchZoom={pinchZoom}
          diagnostics={diagnostics}
          onCameraReady={handleCameraReady}
          onCameraDiagnostic={handleCameraDiagnostic}
          onCameraFieldConditions={handleFieldConditions}
          onCameraZoomChange={handleCameraZoomChange}
          onCameraError={handleCameraError}
          onCaptureAvailable={handleCaptureAvailable}
        />
      </GestureDetector>
      <CameraFlashOverlay style={flashOverlayStyle} />

      <CameraTopBar
        photoCount={capturedPhotos.length}
        flashMode={flashMode}
        onClose={handleClose}
        onDone={handleDone}
        onCycleFlash={cycleFlash}
      />

      <View style={styles.bottomBar}>
        {hasCameraError && (
          <View style={styles.fileTypeChip} accessibilityRole="alert">
            <Text style={styles.fileTypeText}>{cameraCopy.cameraError}</Text>
          </View>
        )}
        <CameraThumbnailStrip
          listRef={listRef}
          photos={capturedPhotos}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
        />
        {cameraModes.supported && (
          <>
            <View style={styles.fileTypeChip}>
              <Text style={styles.fileTypeText}>
                {formatCopy(cameraCopy.savesFileType, {
                  type: cameraCopy.fileTypes[cameraModes.fileType],
                })}
              </Text>
            </View>
            <CameraModeStrip
              modes={cameraModes.modes}
              selected={cameraModes.selected}
              onSelect={cameraModes.select}
              disabled={cameraModes.disabled}
            />
          </>
        )}
        <CameraShutterRow
          onFlip={flipCamera}
          onCapture={handleTakePhoto}
          busy={isTakingPhoto || !isCameraReady}
          disabled={!canCapture || isTakingPhoto || !isCameraReady}
          shutterLabel={cameraCopy.capturePhoto}
        />
      </View>
    </View>
  )
}

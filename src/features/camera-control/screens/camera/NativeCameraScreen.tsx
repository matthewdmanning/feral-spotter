import { reportError } from '@/src/shared/analytics/analytics'
import { cameraCopy } from '@/src/shared/config/text'
import { NativeIdentificationCameraView } from '@/modules/native-identification-camera'
import { useNativeCameraCapture } from '@/src/features/camera-control/hooks/useNativeCameraCapture'
import * as ImagePicker from 'expo-image-picker'
import { Stack } from 'expo-router'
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

/** How far a one-finger drag must go, in dp, to count as a mode swipe. */
const MODE_SWIPE_DISTANCE = 64

export function NativeCameraScreen() {
  const [permission, requestPermission] = ImagePicker.useCameraPermissions()
  const {
    cameraRef,
    listRef,
    position,
    capturedPhotos,
    flashMode,
    isTakingPhoto,
    isCameraReady,
    setIsCameraReady,
    handleCameraReady,
    handleCameraDiagnostic,
    diagnostics,
    isActive,
    maxDetail,
    motionPriority,
    fieldCondition,
    cameraModes,
    disableLowLightBoost,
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

  const { step: stepMode } = cameraModes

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
          .runOnJS(true)
          .maxPointers(1)
          .activeOffsetX([-16, 16])
          .failOffsetY([-16, 16])
          .onEnd((event) => {
            if (Math.abs(event.translationX) < MODE_SWIPE_DISTANCE) return
            stepMode(event.translationX < 0 ? 1 : -1)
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
          onRequestPermission={requestPermission}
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
          disableLowLightBoost={disableLowLightBoost}
          subjectMetering={subjectMetering}
          pinchZoom={pinchZoom}
          diagnostics={diagnostics}
          onCameraReady={handleCameraReady}
          onCameraDiagnostic={handleCameraDiagnostic}
          onCameraFieldConditions={cameraModes.handleFieldConditions}
          onCameraError={(event) => {
            setIsCameraReady(false)
            reportError(
              '[NativeCameraScreen]',
              new Error(event.nativeEvent?.message ?? 'Native camera error'),
            )
          }}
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
        <CameraThumbnailStrip
          listRef={listRef}
          photos={capturedPhotos}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
        />
        {cameraModes.supported && (
          <CameraModeStrip
            modes={cameraModes.modes}
            selected={cameraModes.selected}
            onSelect={cameraModes.select}
          />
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

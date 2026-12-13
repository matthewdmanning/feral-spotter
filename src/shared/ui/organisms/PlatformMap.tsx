/**
 * shared/ui/organisms/PlatformMap.tsx
 *
 * The app's one native map: Apple Maps on iOS, Google Maps on Android
 * (expo-maps supports each on its own platform only). Other platforms draw
 * nothing. Both follow the app's theme mode, not the system appearance, as
 * GlassSurface does. Google's chrome that would cover pins is off.
 */

import {
  AppleMaps,
  GoogleMaps,
  type CameraMoveEvent,
  type CameraPosition,
} from 'expo-maps'
import { Platform, type StyleProp, type ViewStyle } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { GOOGLE_MAP_UI_SETTINGS } from '@/src/shared/lib/mapView'

type AppleMarker = NonNullable<AppleMaps.MapProps['markers']>[number]
type GoogleMarker = NonNullable<GoogleMaps.MapProps['markers']>[number]
/** A polygon both maps can draw. */
type MapPolygon = NonNullable<AppleMaps.MapProps['polygons']>[number] &
  NonNullable<GoogleMaps.MapProps['polygons']>[number]

interface PlatformMapProps {
  style?: StyleProp<ViewStyle>
  cameraPosition: CameraPosition
  /** Each map takes its own marker shape: Apple's symbols, Google's images. */
  appleMarkers?: AppleMarker[]
  googleMarkers?: GoogleMarker[]
  polygons?: MapPolygon[]
  /** The id of the marker or polygon pressed. */
  onFeaturePress?: (id: string) => void
  onCameraMove?: (event: CameraMoveEvent) => void
}

export function PlatformMap({
  style,
  cameraPosition,
  appleMarkers,
  googleMarkers,
  polygons,
  onFeaturePress,
  onCameraMove,
}: PlatformMapProps) {
  const { rt } = useUnistyles()
  const dark = rt.themeName === 'dark'
  const onPress = onFeaturePress
    ? ({ id }: { id?: string }) => {
        if (id) onFeaturePress(id)
      }
    : undefined

  if (Platform.OS === 'ios') {
    return (
      <AppleMaps.View
        style={style}
        colorScheme={
          dark ? AppleMaps.MapColorScheme.DARK : AppleMaps.MapColorScheme.LIGHT
        }
        cameraPosition={cameraPosition}
        markers={appleMarkers}
        polygons={polygons}
        onMarkerClick={onPress}
        onPolygonClick={onPress}
        onCameraMove={onCameraMove}
      />
    )
  }
  if (Platform.OS === 'android') {
    return (
      <GoogleMaps.View
        style={style}
        colorScheme={
          dark
            ? GoogleMaps.MapColorScheme.DARK
            : GoogleMaps.MapColorScheme.LIGHT
        }
        cameraPosition={cameraPosition}
        uiSettings={GOOGLE_MAP_UI_SETTINGS}
        markers={googleMarkers}
        polygons={polygons}
        onMarkerClick={onPress}
        onPolygonClick={onPress}
        onCameraMove={onCameraMove}
      />
    )
  }
  return null
}

/**
 * features/draft-submission/screens/location-picker
 * Manual Submission-location selection on a device-native map (ADR 0002).
 * The map is draggable under a fixed centre pin; the Submission location is
 * whatever point sits under the pin when the user confirms. Reached for a
 * `pin` method or as the fallback when a Live fix is unavailable.
 */

import { commonCopy, submissionCopy } from '@/src/shared/config/text'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { useSubmissionStore } from '@/src/shared/hooks/useSubmissionStore'
import { PlatformMap } from '@/src/shared/ui/organisms/PlatformMap'
import { router } from 'expo-router'
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin'
import { useCallback } from 'react'
import { Text } from '@/src/shared/ui/atoms/Text'
import { Platform, View } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { styles } from './index.styles'
import { usePinCenter } from '@/src/features/draft-submission/screens/location-picker/usePinCenter'
import { FEATURE_FLAGS, PLACE_SEARCH_URL } from '@/src/shared/config/constants'
import {
  hasAcceptedConsent,
  useConsentStore,
} from '@/src/shared/consent/useConsentStore'
import { PlaceSearch } from './PlaceSearch'

export default function LocationPickerScreen() {
  const { theme } = useUnistyles()
  const setSubmissionLocation = useSubmissionStore(
    (s) => s.setSubmissionLocation,
  )
  const setLocationSource = useSubmissionStore((s) => s.setLocationSource)

  const {
    camera,
    centerKnown,
    searched,
    handleCameraMove,
    currentCenter,
    moveTo,
  } = usePinCenter()
  const consented = useConsentStore(() => hasAcceptedConsent())
  // Android only: Google forbids Places content with a non-Google map.
  const canSearch =
    FEATURE_FLAGS.placeSearch &&
    Boolean(PLACE_SEARCH_URL) &&
    Platform.OS === 'android' &&
    consented
  // Favors nearby results. A point the user has not chosen says nothing.
  const searchBias = useCallback(
    () => (centerKnown ? currentCenter() : null),
    [centerKnown, currentCenter],
  )

  const handleSetLocation = useCallback(() => {
    // Mark this as a manual pin first — the background Live-fix reacquire
    // (src/core/location/liveFix.ts) checks this before writing a new fix, so it
    // never clobbers a location the user picked by hand.
    setLocationSource('pin')
    setSubmissionLocation(currentCenter())
    router.back()
  }, [setLocationSource, setSubmissionLocation, currentCenter])

  const handleCancel = useCallback(() => {
    router.back()
  }, [])

  return (
    <View style={styles.root}>
      {canSearch ? <PlaceSearch bias={searchBias} onPlace={moveTo} /> : null}
      <View style={styles.map} testID="location-map-viewport">
        <PlatformMap
          style={styles.map}
          cameraPosition={camera}
          onCameraMove={handleCameraMove}
        />

        {/* Fixed centre pin — a non-interactive overlay, not a map marker. The
          tip sits at the map centre (translated up by its own height). */}
        <View
          testID="location-map-pin"
          style={styles.pinOverlay}
          pointerEvents="none"
        >
          <MapPinIcon
            size={theme.iconSize.xxl}
            color={theme.colors.accent}
            weight="fill"
            style={styles.pin}
          />
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.hint}>
          {centerKnown
            ? submissionCopy.locationPicker.placePin
            : searched
              ? submissionCopy.locationPicker.adjustPin
              : submissionCopy.locationPicker.noLocation}
        </Text>
        <ButtonRow>
          <AppButton variant="secondary" onPress={handleCancel}>
            {commonCopy.cancel}
          </AppButton>
          <AppButton onPress={handleSetLocation} disabled={!centerKnown}>
            {submissionCopy.locationPicker.setLocation}
          </AppButton>
        </ButtonRow>
      </View>
    </View>
  )
}

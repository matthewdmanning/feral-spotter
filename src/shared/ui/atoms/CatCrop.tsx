/**
 * shared/ui/atoms/CatCrop.tsx
 * A square that shows one cat's box cut out of its photo — the Profile Pic.
 * Same crop math as the inset-crop bubble (lib/insetCrop/imageRect.ts), so a
 * Profile Pic frames the cat the way Cat Form showed it.
 *
 * With no photo, or a photo that fails to load (a camera file deleted at
 * draft teardown with no cloud copy), it shows a cat glyph instead.
 */

import { captureHandledError } from '@/src/shared/analytics/analytics'
import { commonCopy } from '@/src/shared/config/text'
import { bubbleImageRect } from '@/src/shared/lib/geometry/imageRect'
import type { NormalisedBox } from '@/src/shared/lib/geometry/cropProjection'
import { Image } from 'expo-image'
import { CatIcon } from 'phosphor-react-native/src/icons/Cat'
import { useState } from 'react'
import { View, type StyleProp, type ViewStyle } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { styles } from './CatCrop.styles'

/** The fallback cat glyph fills half the frame, leaving a calm margin. */
const GLYPH_SCALE = 0.5

interface CatCropProps {
  uri: string | undefined
  box: NormalisedBox | undefined
  size: number
  /** The cat's palette color, when it has one. */
  borderColor?: string
  style?: StyleProp<ViewStyle>
  accessibilityLabel?: string
}

export function CatCrop({
  uri,
  box,
  size,
  borderColor,
  style,
  accessibilityLabel = commonCopy.catProfilePicture,
}: CatCropProps) {
  const { theme } = useUnistyles()
  const [natural, setNatural] = useState({ w: 0, h: 0 })
  const [failed, setFailed] = useState(false)
  // A reused CatCrop showing a new photo must not keep the old photo's load
  // failure or natural size.
  const [shownUri, setShownUri] = useState(uri)
  if (shownUri !== uri) {
    setShownUri(uri)
    setFailed(false)
    setNatural({ w: 0, h: 0 })
  }
  const showPhoto = Boolean(uri && box) && !failed

  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size },
        borderColor ? { borderColor } : null,
        style,
      ]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {showPhoto && box ? (
        <Image
          source={{ uri }}
          cachePolicy="memory-disk"
          style={[
            styles.image,
            bubbleImageRect(box, natural.w, natural.h, size),
          ]}
          contentFit="cover"
          onLoad={(e) => setNatural({ w: e.source.width, h: e.source.height })}
          onError={() => {
            captureHandledError('[CatCrop] load photo')
            setFailed(true)
          }}
        />
      ) : (
        <CatIcon
          size={size * GLYPH_SCALE}
          color={theme.colors.accentSoftText}
          weight="duotone"
        />
      )}
    </View>
  )
}

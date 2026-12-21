import { useState } from 'react'
import { View } from 'react-native'
import { Image } from 'expo-image'
import { Text } from '@/src/shared/ui/atoms/Text'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { FieldRow } from '@/src/shared/ui/molecules/FieldRow'
import { catCountLabel } from '@/src/shared/utils/catCountLabel'
import { formatCopy, organizationCopy } from '@/src/shared/config/text'
import { describeCat } from '@/src/features/draft-submission/lib/attributes'
import { OrganizationLoading } from '@/src/features/organizations/components/OrganizationLoading'
import { styles } from '@/src/features/organizations/components/styles'
import { styles as sharing } from '@/src/features/organizations/sharing/components/styles'
import type { SharedSighting } from '@/src/features/organizations/sharing/hooks/useSharedSightings'
import { sightingLocationLabel } from '@/src/features/organizations/sharing/lib/sightings'
import { useSharedPhoto } from '@/src/features/organizations/sharing/hooks/useSharedPhoto'
import { PinInteractions } from '@/src/features/organizations/interactions/components/PinInteractions'

const copy = organizationCopy.sharedSightings

/** One photo; reports when it has loaded or failed so the next can start. */
function SharedPhoto({
  uid,
  organizationId,
  sighting,
  index,
  onSettled,
}: {
  uid: string
  organizationId: string
  sighting: SharedSighting
  index: number
  onSettled: () => void
}) {
  const { image, error, retry } = useSharedPhoto({
    uid,
    organizationId,
    sightingId: sighting.id,
    index,
    onSettled,
  })
  return image ? (
    <Image
      source={{ uri: image }}
      // Shared photos stay memory-only, like the rest of the shared view.
      cachePolicy="none"
      style={sharing.photo}
      contentFit="contain"
      accessibilityLabel={formatCopy(copy.photo, { number: index + 1 })}
    />
  ) : error ? (
    <View style={styles.fieldGroup}>
      <Text accessibilityRole="alert" style={styles.hint}>
        {error}
      </Text>
      <TextButton onPress={retry}>{copy.retryPhoto}</TextButton>
    </View>
  ) : (
    <OrganizationLoading label={copy.loadingPhoto} />
  )
}

/**
 * Photos load one at a time: each is a resized image from a single-instance
 * function, so requesting all at once only queues them behind each other.
 */
function SharedPhotos({
  uid,
  organizationId,
  sighting,
}: {
  uid: string
  organizationId: string
  sighting: SharedSighting
}) {
  const [settled, setSettled] = useState(0)
  const [onSettled] = useState(() => () => setSettled((count) => count + 1))
  return Array.from(
    { length: Math.min(sighting.photoCount, settled + 1) },
    (_, index) => (
      <SharedPhoto
        key={index}
        uid={uid}
        organizationId={organizationId}
        sighting={sighting}
        index={index}
        onSettled={onSettled}
      />
    ),
  )
}

export function SightingDetails({
  uid,
  organizationId,
  sighting,
}: {
  uid: string
  organizationId: string
  sighting: SharedSighting
}) {
  return (
    <GlassSurface kind="card" style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        {catCountLabel(sighting.catCount)}
      </Text>
      <Text style={styles.body}>{sightingLocationLabel(sighting)}</Text>
      {sighting.cats?.map((cat, index) => (
        <View key={index} style={styles.fieldGroup}>
          <Text style={styles.subtitle}>
            {formatCopy(copy.cat, { number: index + 1 })}
          </Text>
          {describeCat(cat).map(({ label, value }) => (
            <FieldRow key={label} label={label} value={value} />
          ))}
        </View>
      ))}
      <SharedPhotos
        uid={uid}
        organizationId={organizationId}
        sighting={sighting}
      />
      <PinInteractions organizationId={organizationId} pinId={sighting.id} />
    </GlassSurface>
  )
}

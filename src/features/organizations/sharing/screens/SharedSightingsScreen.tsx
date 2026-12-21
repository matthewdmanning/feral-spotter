import { useState } from 'react'
import { useLocalSearchParams, Stack } from 'expo-router'
import { Text } from '@/src/shared/ui/atoms/Text'
import { KeyboardScreen } from '@/src/shared/ui/organisms/KeyboardScreen'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { organizationCopy } from '@/src/shared/config/text'
import { OrganizationQueryStatus } from '@/src/features/organizations/components/OrganizationQueryStatus'
import { styles } from '@/src/features/organizations/components/styles'
import { styles as layout } from '@/src/features/organizations/components/screenLayout.styles'

import { useSharedSightings } from '@/src/features/organizations/sharing/hooks/useSharedSightings'
import { sightingItemLabel } from '@/src/features/organizations/sharing/lib/sightings'
import { SharedSightingsMap } from '@/src/features/organizations/sharing/components/SharedSightingsMap'
import { SightingDetails } from '@/src/features/organizations/sharing/screens/SightingDetails'

const copy = organizationCopy.sharedSightings

export default function SharedSightingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const query = useSharedSightings(id)
  const [selectedId, select] = useState<string | null>(null)
  const [mapTouched, setMapTouched] = useState(false)
  const uid = query.uid
  const selected = query.sightings.find((s) => s.id === selectedId)
  return (
    <KeyboardScreen
      style={layout.screen}
      scrollStyle={layout.scroll}
      contentContainerStyle={layout.content}
      scrollEnabled={!mapTouched}
    >
      <Stack.Screen options={{ title: copy.title }} />
      <Text style={styles.hint}>{copy.mapNotice}</Text>
      <OrganizationQueryStatus
        query={query}
        copy={copy}
        refreshDisabled={!query.enabled}
        onRefresh={() => {
          select(null)
          void query.refresh()
        }}
      >
        {!query.enabled && <Text style={styles.body}>{copy.unavailable}</Text>}
      </OrganizationQueryStatus>
      <SharedSightingsMap
        sightings={query.sightings}
        onSelect={select}
        onTouchActiveChange={setMapTouched}
      />
      {/* Beside the map, not below the list: a map tap shows its result. */}
      {uid && selected && (
        <SightingDetails
          key={`${uid}-${id}-${selected.id}`}
          uid={uid}
          organizationId={id}
          sighting={selected}
        />
      )}
      {query.isEmpty && (
        <Text style={styles.body}>
          {query.cursor ? copy.emptyPage : copy.empty}
        </Text>
      )}
      {query.sightings.map((s, index) => (
        <TextButton key={s.id} onPress={() => select(s.id)}>
          {sightingItemLabel(s, index)}
        </TextButton>
      ))}
      {!!query.cursor && (
        <AppButton
          disabled={query.busy}
          onPress={() => {
            void query.loadMore()
          }}
        >
          {copy.loadMore}
        </AppButton>
      )}
    </KeyboardScreen>
  )
}

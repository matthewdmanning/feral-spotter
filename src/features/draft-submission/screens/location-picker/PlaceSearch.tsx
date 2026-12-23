/**
 * features/draft-submission/screens/location-picker/PlaceSearch.tsx
 * The search field over the Map picker and its suggestions. The list carries
 * the "Google Maps" attribution Google requires beside its content.
 * https://developers.google.com/maps/documentation/places/web-service/policies
 */
import { submissionCopy } from '@/src/shared/config/text'
import type { MapPoint } from '@/src/shared/lib/mapView'
import { Text } from '@/src/shared/ui/atoms/Text'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { Pressable, ScrollView, View } from 'react-native'
import { styles } from './PlaceSearch.styles'
import { usePlaceSearch } from './usePlaceSearch'

interface PlaceSearchProps {
  /** Where results should be favored, or null. */
  bias: () => MapPoint | null
  onPlace: (point: MapPoint) => void
}

export function PlaceSearch({ bias, onPlace }: PlaceSearchProps) {
  const { query, suggestions, status, changeQuery, choose } = usePlaceSearch(
    bias,
    onPlace,
  )
  const copy = submissionCopy.locationPicker
  // Listed suggestions stay in place while the next ones load: no jump.
  const message = {
    idle: null,
    searching: suggestions.length === 0 ? copy.searching : null,
    empty: copy.searchEmpty,
    failed: copy.searchFailed,
  }[status]

  return (
    <View style={styles.root}>
      <TextField
        value={query}
        onChangeText={changeQuery}
        placeholder={copy.searchPlaceholder}
        accessibilityLabel={copy.searchPlaceholder}
        autoCorrect={false}
        returnKeyType="search"
      />
      {message ? (
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
      {suggestions.length > 0 ? (
        <View style={styles.results}>
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {suggestions.map((suggestion) => (
              <Pressable
                key={suggestion.placeId}
                accessibilityRole="button"
                onPress={() => void choose(suggestion)}
                style={styles.row}
              >
                <Text style={styles.rowText}>{suggestion.text}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={styles.attribution}>{copy.googleAttribution}</Text>
        </View>
      ) : null}
    </View>
  )
}

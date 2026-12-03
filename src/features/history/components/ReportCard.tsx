import { BUTTON_ROW_STACK_FONT_SCALE } from '@/src/shared/config/constants'
import { formatCopy, formatCount, historyCopy } from '@/src/shared/config/text'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { memo } from 'react'
import {
  StatusIcon,
  StatusText,
} from '@/src/features/history/components/StatusIcon'
import {
  sightingPhotoCount,
  type SubmissionCacheFile,
} from '@/src/shared/lib/submissionCache'
import { selectionHaptic } from '@/src/shared/lib/haptics'
import {
  reportCardTime,
  sightingCardAction,
} from '@/src/features/history/lib/history'
import { formatDateTime } from '@/src/shared/utils/formatDateTime'
import { router } from 'expo-router'
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight'
import { Text } from '@/src/shared/ui/atoms/Text'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { styles } from './ReportCard.styles'

interface ReportCardProps {
  cache: SubmissionCacheFile
  /** The draft Home would resume; that one In Progress card resumes it. */
  resumableId: string | undefined
  onOpen?: () => void
  plain?: boolean
}

// Keep recycled history cells memoized while the cache and resume target are unchanged.
export const ReportCard = memo(function ReportCard({
  cache,
  resumableId,
  onOpen,
  plain = false,
}: ReportCardProps) {
  const { theme } = useUnistyles()
  const { fontScale } = useWindowDimensions()
  const stacked = plain || fontScale >= BUTTON_ROW_STACK_FONT_SCALE
  const catCount = cache.cats.length
  const photoCount = sightingPhotoCount(cache)
  const when = formatDateTime(reportCardTime(cache))
  const action = sightingCardAction(cache, resumableId)

  const row = (
    <View style={[styles.row, stacked && styles.rowStacked]}>
      <View style={[styles.left, stacked && styles.leftStacked]}>
        <StatusIcon status={cache.status} />
        <Text style={styles.catCount}>
          {catCount === 0
            ? historyCopy.noCatsCount
            : formatCopy(historyCopy.catsCount, { count: catCount })}
        </Text>
      </View>
      <View style={styles.centre}>
        <Text style={styles.datetime}>{when}</Text>
      </View>
      <View style={[styles.right, stacked && styles.rightStacked]}>
        {photoCount > 0 && (
          <Text style={styles.photoCount}>
            {formatCount(historyCopy.photoCount, photoCount)}
          </Text>
        )}
        <StatusText status={cache.status} style={styles.status} />
      </View>
      {action && (
        <CaretRightIcon size={theme.iconSize.sm} color={theme.colors.muted} />
      )}
    </View>
  )

  const content = plain ? (
    <View style={styles.plainCard}>{row}</View>
  ) : (
    <GlassSurface kind="card" style={styles.card}>
      {row}
    </GlassSurface>
  )

  // An abandoned draft has nothing to open, so it is not a button.
  if (!action) return content

  return (
    <Pressable
      style={({ pressed }) => pressed && styles.pressed}
      onPress={() => {
        selectionHaptic()
        onOpen?.()
        if (action === 'resume') {
          router.navigate('/submission/create')
        } else {
          router.push({ pathname: '/sighting/[id]', params: { id: cache.id } })
        }
      }}
      accessibilityRole="button"
      accessibilityLabel={formatCopy(historyCopy.card, {
        status: historyCopy.statuses[cache.status],
        when,
      })}
      accessibilityHint={
        action === 'resume' ? historyCopy.resumeHint : historyCopy.openHint
      }
    >
      {content}
    </Pressable>
  )
})

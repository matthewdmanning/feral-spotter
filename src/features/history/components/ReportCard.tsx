import { catCountLabel } from '@/src/shared/utils/catCountLabel'
import {
  formatCopy,
  formatCount,
  historyCopy,
  submissionCopy,
} from '@/src/shared/config/text'
import { useSubmittedQueueStore } from '@/src/features/draft-submission/hooks/useSubmittedQueueStore'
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
import { openSighting } from '@/src/features/history/hooks/openSighting'
import {
  reportCardTime,
  sightingCardAction,
  sightingRoute,
} from '@/src/features/history/lib/history'
import {
  formatDate,
  formatDateTime,
  formatTime,
} from '@/src/shared/utils/formatDateTime'
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight'
import { Text } from '@/src/shared/ui/atoms/Text'
import { Pressable, View } from 'react-native'
import { useStackForFontScale } from '@/src/shared/hooks/useStackForFontScale'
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
  const largeText = useStackForFontScale()
  const stacked = plain || largeText
  const catCount = cache.cats.length
  const photoCount = sightingPhotoCount(cache)
  const time = reportCardTime(cache)
  const when = formatDateTime(time)
  const action = sightingCardAction(cache, resumableId)
  const route = sightingRoute(cache, resumableId)
  // #581: a submitted Sighting still in the upload queue says how far it is.
  const queued = useSubmittedQueueStore((s) =>
    s.entries.find((e) => e.cacheId === cache.id),
  )
  const upload = queued && [
    formatCopy(historyCopy.upload.progress, {
      uploaded: queued.photos.filter((p) => p.uploaded).length,
      total: queued.photos.length,
    }),
    ...(queued.status === 'failed'
      ? [
          (queued.refusal &&
            submissionCopy.alerts.uploadRefused[queued.refusal]) ||
            historyCopy.upload.retry,
        ]
      : []),
  ]

  const row = (
    <View style={[styles.row, stacked && styles.rowStacked]}>
      <View style={[styles.left, stacked && styles.leftStacked]}>
        <StatusIcon status={cache.status} />
        <Text style={styles.catCount}>{catCountLabel(catCount)}</Text>
      </View>
      <View style={styles.centre}>
        {/* Date over time: each line keeps its words together. */}
        <Text style={styles.datetime}>{formatDate(time)}</Text>
        <Text style={styles.datetime}>{formatTime(time)}</Text>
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

  const body = (
    <>
      {row}
      {upload?.map((line) => (
        <Text key={line} style={styles.upload}>
          {line}
        </Text>
      ))}
    </>
  )

  const content = plain ? (
    <View style={styles.plainCard}>{body}</View>
  ) : (
    <GlassSurface kind="card" style={styles.card}>
      {body}
    </GlassSurface>
  )

  // An abandoned draft has nothing to open, so it is not a button.
  if (!action || !route) return content

  return (
    <Pressable
      style={({ pressed }) => pressed && styles.pressed}
      onPress={() => {
        selectionHaptic()
        onOpen?.()
        openSighting(route)
      }}
      accessibilityRole="button"
      accessibilityLabel={[
        formatCopy(historyCopy.card, {
          status: historyCopy.statuses[cache.status],
          when,
        }),
        ...(upload ?? []),
      ].join(', ')}
      accessibilityHint={
        action === 'resume' ? historyCopy.resumeHint : historyCopy.openHint
      }
    >
      {content}
    </Pressable>
  )
})

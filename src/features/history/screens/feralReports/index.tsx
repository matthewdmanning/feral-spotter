import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { AmbientBackground } from '@/src/shared/ui/atoms/AmbientBackground'
import { StatusDot } from '@/src/features/history/components/StatusIcon'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { DialogShell } from '@/src/shared/ui/organisms/DialogShell'
import { ReportCard } from '@/src/features/history/components/ReportCard'
import { SightingsMap } from '@/src/features/history/components/SightingsMap'
import { useFeralReports } from '@/src/features/history/hooks/useFeralReports'
import type {
  CacheStatus,
  SubmissionCacheFile,
} from '@/src/shared/lib/submissionCache'
import { useSpotChooser } from '@/src/features/history/hooks/useSpotChooser'
import { Stack } from 'expo-router'
import { useCallback, useState } from 'react'
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock'
import { FlashList } from '@shopify/flash-list'
import { Text } from '@/src/shared/ui/atoms/Text'
import { ActivityIndicator, RefreshControl, View } from 'react-native'
import { commonCopy, formatCopy, historyCopy } from '@/src/shared/config/text'
import { useUnistyles } from 'react-native-unistyles'
import { styles } from './index.styles'

const STATUSES: CacheStatus[] = [
  'In Progress',
  'Sending',
  'Submitted',
  'Failed',
]

const Separator = () => <View style={styles.separator} />
const keyExtractor = (cache: SubmissionCacheFile) => cache.id

export default function FeralReportsScreen() {
  const { theme } = useUnistyles()
  const { caches, spots, resumableId, status, refreshing, onRefresh } =
    useFeralReports()
  // Let a map gesture pan the map instead of the surrounding history list.
  const [scrollEnabled, setScrollEnabled] = useState(true)
  const handleTouchActiveChange = useCallback((active: boolean) => {
    setScrollEnabled(!active)
  }, [])
  const { onSpotPress, chooser, closeChooser } = useSpotChooser(
    caches,
    spots,
    resumableId,
  )
  const renderItem = useCallback(
    ({ item }: { item: SubmissionCacheFile }) => (
      <ReportCard cache={item} resumableId={resumableId} />
    ),
    [resumableId],
  )

  return (
    <>
      {/*
        Reached only as a tab ((home-tabs)/feral-reports), where native
        tabs draw no header — see (home-tabs)/_layout.tsx. The root-stack
        duplicate route was removed (it made /feral-reports ambiguous).
        headerShown stays off so this screen's in-body title row (below)
        is its only header.
      */}
      <Stack.Screen
        options={{ title: historyCopy.title, headerShown: false }}
      />
      {chooser && (
        <DialogShell
          title={historyCopy.spotSightings}
          onRequestClose={closeChooser}
        >
          <View style={styles.spotSightings}>
            {chooser.map((cache) => (
              <ReportCard
                key={cache.id}
                plain
                cache={cache}
                resumableId={resumableId}
                onOpen={closeChooser}
              />
            ))}
            <ButtonRow>
              <AppButton variant="secondary" onPress={closeChooser}>
                {commonCopy.cancel}
              </AppButton>
            </ButtonRow>
          </View>
        </DialogShell>
      )}
      <View style={styles.screen}>
        <AmbientBackground />
        {/* FlashList (already the app's list library), not ScrollView + map:
            a long history recycles the cards near the screen. The title row,
            legend and empty state ride in the list's own header and empty
            slots, so there is one scroller. FlashList's content style takes
            padding only, so the card gap is ItemSeparatorComponent. */}
        <FlashList
          style={styles.root}
          data={caches}
          extraData={resumableId}
          scrollEnabled={scrollEnabled}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.accent}
            />
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.headerRow}>
                <Text style={styles.title}>{historyCopy.title}</Text>
                <Text style={styles.total}>
                  {formatCopy(historyCopy.total, { count: caches.length })}
                </Text>
              </View>
              <SightingsMap
                spots={spots}
                onSpotPress={onSpotPress}
                onTouchActiveChange={handleTouchActiveChange}
                onRetry={status === 'failed' ? onRefresh : undefined}
              />
              {caches.length > 0 && (
                <View style={styles.legend}>
                  {STATUSES.map((s) => (
                    <View key={s} style={styles.legendItem}>
                      <StatusDot status={s} style={styles.legendDot} />
                      <Text style={styles.legendLabel}>
                        {historyCopy.statuses[s]}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            // NAV-5: only a finished read with no Sightings is "empty".
            status === 'loading' ? (
              <ActivityIndicator
                style={styles.loading}
                color={theme.colors.accent}
                accessibilityLabel={historyCopy.loading}
              />
            ) : status === 'failed' ? null : (
              <GlassSurface kind="card" style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <ClockIcon
                    size={theme.iconSize.xl}
                    color={theme.colors.accentSoftText}
                  />
                </View>
                <Text style={styles.emptyTitle}>{historyCopy.emptyTitle}</Text>
                <Text style={styles.emptyBody}>{historyCopy.emptyBody}</Text>
              </GlassSurface>
            )
          }
        />
      </View>
    </>
  )
}

import { View } from 'react-native'
import { Text } from '@/src/shared/ui/atoms/Text'
import { Stack } from 'expo-router'
import { GlassSurface } from '@/src/shared/ui/atoms/GlassSurface'
import { TextField } from '@/src/shared/ui/atoms/TextField'
import { AppButton } from '@/src/shared/ui/atoms/AppButton'
import { TextButton } from '@/src/shared/ui/atoms/TextButton'
import { ButtonRow } from '@/src/shared/ui/molecules/ButtonRow'
import { SortableList } from '@/src/shared/ui/molecules/SortableList'
import { KeyboardScreen } from '@/src/shared/ui/organisms/KeyboardScreen'
import {
  commonCopy,
  formatCopy,
  navigationCopy,
  organizationCopy,
} from '@/src/shared/config/text'
import { LinkRow } from '@/src/shared/ui/molecules/LinkRow'
import { ShareNetworkIcon } from 'phosphor-react-native/src/icons/ShareNetwork'
import { MemberCard } from '@/src/features/organizations/membership/components/MemberCard'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import { OrganizationQueryStatus } from '@/src/features/organizations/components/OrganizationQueryStatus'
import { styles } from '@/src/features/organizations/components/styles'
import { styles as layout } from '@/src/features/organizations/components/screenLayout.styles'
import { useMembershipsScreen } from '@/src/features/organizations/membership/hooks/useMembershipsScreen'
import { INVITE_CODE_LENGTH } from '@/src/shared/types/Organizations'

function MembershipsForm() {
  const copy = organizationCopy.membership
  const screen = useMembershipsScreen()
  const { query, memberships } = screen
  return (
    <KeyboardScreen
      style={layout.screen}
      scrollStyle={layout.scroll}
      contentContainerStyle={layout.content}
      scrollEnabled={!screen.dragging}
      footer={
        screen.arranging && (
          <View style={layout.footer}>
            <ButtonRow>
              <AppButton
                key="cancel"
                variant="secondary"
                disabled={screen.dragging}
                onPress={screen.cancelArranging}
              >
                {commonCopy.cancel}
              </AppButton>
              <AppButton
                key="save"
                disabled={screen.dragging}
                onPress={screen.saveOrder}
              >
                {copy.saveOrder}
              </AppButton>
            </ButtonRow>
          </View>
        )
      }
    >
      <Stack.Screen
        options={{
          title: copy.title,
          headerRight: () =>
            screen.canArrange ? (
              <TextButton onPress={screen.startArranging}>
                {copy.arrange}
              </TextButton>
            ) : null,
        }}
      />
      {screen.arranging ? (
        <SortableList
          data={memberships}
          keyOf={(member) => member.organizationId}
          handleLabel={(member) =>
            formatCopy(copy.move, { name: member.organizationName })
          }
          onReorder={screen.setDraftOrder}
          onDragActiveChange={screen.setDragging}
          renderItem={(member) => (
            <GlassSurface kind="card" style={styles.card}>
              <Text accessibilityRole="header" style={styles.title}>
                {member.organizationName}
              </Text>
            </GlassSurface>
          )}
        />
      ) : (
        <>
          <OrganizationQueryStatus
            query={query}
            copy={copy}
            onRefresh={() => {
              void query.request()
            }}
          />
          {screen.signedIn && (
            <GlassSurface kind="card" style={styles.card}>
              <Text accessibilityRole="header" style={styles.title}>
                {copy.join}
              </Text>
              <Text style={styles.body}>{copy.disclosure}</Text>
              {!screen.hasName && (
                <Text style={styles.hint}>{copy.nameRequired}</Text>
              )}
              <TextField
                label={copy.inviteCode}
                value={screen.code}
                maxLength={INVITE_CODE_LENGTH}
                editable={!query.busy}
                onChangeText={screen.setCode}
                autoCorrect={false}
              />
              <AppButton disabled={!screen.canJoin} onPress={screen.join}>
                {copy.request}
              </AppButton>
            </GlassSurface>
          )}
          {screen.showEmpty && <Text style={styles.hint}>{copy.empty}</Text>}
          {memberships.map((member) => (
            <MemberCard
              key={member.organizationId}
              member={member}
              query={query}
            >
              <TextButton
                onPress={() => screen.openOrganization(member.organizationId)}
              >
                {formatCopy(organizationCopy.overview.open, {
                  name: member.organizationName,
                })}
              </TextButton>
            </MemberCard>
          ))}
          {screen.signedIn && (
            <GlassSurface kind="card" style={styles.card}>
              <LinkRow
                label={navigationCopy.organizationSharing}
                Icon={ShareNetworkIcon}
                onPress={screen.openSharing}
              />
            </GlassSurface>
          )}
        </>
      )}
    </KeyboardScreen>
  )
}

export default function MembershipsScreen() {
  const uid = useAuthStore((s) => s.user?.uid)
  return <MembershipsForm key={uid ?? 'signed-out'} />
}

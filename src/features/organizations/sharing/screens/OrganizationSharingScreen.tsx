/**
 * The fields offered to every organization, and the permissions already
 * given. Opened from the Organizations tab and from a Sighting's sharing
 * card, so Back returns to either.
 */

import { OrganizationPermissions } from '@/src/features/organizations/sharing/components/OrganizationPermissions'
import { SharingSettings } from '@/src/features/organizations/sharing/components/SharingSettings'
import { KeyboardScreen } from '@/src/shared/ui/organisms/KeyboardScreen'
import { styles } from './OrganizationSharingScreen.styles'

export default function OrganizationSharingScreen() {
  return (
    <KeyboardScreen
      style={styles.root}
      scrollStyle={styles.scroll}
      contentContainerStyle={styles.content}
    >
      <SharingSettings />
      <OrganizationPermissions />
    </KeyboardScreen>
  )
}

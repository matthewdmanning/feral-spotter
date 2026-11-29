/** Production adapter for the unlink port: the Admin SDK. */

import { getAuth } from 'firebase-admin/auth'
import type { UnlinkPorts } from './unlinkSignInProvider'

export function createUnlinkPorts(): UnlinkPorts {
  return {
    readAccount: async (uid) => {
      const user = await getAuth().getUser(uid)
      return {
        providerIds: user.providerData.map(({ providerId }) => providerId),
        emailVerified: user.emailVerified,
      }
    },
    unlinkProvider: async (uid, firebaseProviderId) => {
      await getAuth().updateUser(uid, {
        providersToUnlink: [firebaseProviderId],
      })
    },
  }
}

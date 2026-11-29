/** Production adapters for the sign-in method ports: the Admin SDK. */

import { randomBytes } from 'node:crypto'
import { getAuth, type UserRecord } from 'firebase-admin/auth'
import { firestoreSignInMethods } from './firestoreSignInMethods'
import type { AuthAccountSummary, RestorePorts } from './restoreSignInMethods'
import { signInMethodRecord, type SignInMethodStore } from './signInMethods'
import type { UnlinkPorts } from './unlinkSignInProvider'

/** Admin `listUsers` returns at most 1000 users per page. */
const LIST_PAGE_SIZE = 1000

export function createUnlinkPorts(
  store: SignInMethodStore = firestoreSignInMethods,
): UnlinkPorts {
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
    recordSignInMethods: async (uid) => {
      const user = await getAuth().getUser(uid)
      await store.record(uid, signInMethodRecord(user))
    },
  }
}

const summarize = (user: UserRecord): AuthAccountSummary => ({
  uid: user.uid,
  ...(user.email ? { email: user.email } : {}),
  disabled: user.disabled,
  providerIds: user.providerData.map(({ providerId }) => providerId),
})

export function createRestorePorts(
  store: SignInMethodStore = firestoreSignInMethods,
): RestorePorts {
  return {
    listAccounts: async (pageToken) => {
      const { users, pageToken: nextPageToken } = await getAuth().listUsers(
        LIST_PAGE_SIZE,
        pageToken,
      )
      return { accounts: users.map(summarize), nextPageToken }
    },
    readAccount: async (uid) => {
      try {
        return summarize(await getAuth().getUser(uid))
      } catch (error) {
        if ((error as { code?: string }).code === 'auth/user-not-found')
          return null
        throw error
      }
    },
    recorded: (uid) => store.read(uid),
    // 32 random bytes: nobody knows it, it is never stored or logged. The
    // person signs in through Reset Password or an email sign-in link.
    // `email` is given only when the Auth user lost its own; the address is
    // set, `emailVerified` is left to the service.
    setUnknownPassword: async (uid, email) => {
      await getAuth().updateUser(uid, {
        ...(email ? { email } : {}),
        password: randomBytes(32).toString('base64url'),
      })
    },
    linkProvider: async (uid, provider) => {
      await getAuth().updateUser(uid, { providerToLink: provider })
    },
  }
}

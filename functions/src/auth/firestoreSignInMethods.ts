/**
 * Firestore layout for the sign-in method record (#400):
 *   signInMethods/{uid}   { email?, providers: LinkedProvider[], updatedAt }
 * Rules deny all client access; only Functions write it.
 */

import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import type { LinkedProvider, SignInMethodStore } from './signInMethods'

export const SIGN_IN_METHODS_COLLECTION = 'signInMethods'

const recordRef = (uid: string) =>
  getFirestore().collection(SIGN_IN_METHODS_COLLECTION).doc(uid)

export const firestoreSignInMethods: SignInMethodStore = {
  record: async (uid, { email, providers }) => {
    await recordRef(uid).set({
      ...(email ? { email } : {}),
      providers,
      updatedAt: FieldValue.serverTimestamp(),
    })
  },
  read: async (uid) => {
    const data = (await recordRef(uid).get()).data()
    return {
      ...(typeof data?.email === 'string' ? { email: data.email } : {}),
      providers: Array.isArray(data?.providers)
        ? (data.providers as LinkedProvider[])
        : [],
    }
  },
  // Deleting a missing document succeeds, so a retry is safe.
  erase: async (uid) => {
    await recordRef(uid).delete()
  },
}

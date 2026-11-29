/**
 * Firestore layout for the sign-in method record (#400):
 *   signInMethods/{uid}   { email?, providers: LinkedProvider[], updatedAt }
 *                       | { erasing: true }   (account erasure's tombstone)
 * Rules deny all client access; only Functions write it.
 */

import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import type { LinkedProvider, SignInMethodStore } from './signInMethods'

export const SIGN_IN_METHODS_COLLECTION = 'signInMethods'

const recordRef = (uid: string) =>
  getFirestore().collection(SIGN_IN_METHODS_COLLECTION).doc(uid)

export const firestoreSignInMethods: SignInMethodStore = {
  // A transaction, so a sign-in write racing account erasure (it can pass
  // the Auth check until the Auth user goes) never recreates the record
  // over the tombstone.
  record: async (uid, { email, providers }) => {
    const ref = recordRef(uid)
    await getFirestore().runTransaction(async (transaction) => {
      if ((await transaction.get(ref)).get('erasing') === true) return
      transaction.set(ref, {
        ...(email ? { email } : {}),
        providers,
        updatedAt: FieldValue.serverTimestamp(),
      })
    })
  },
  read: async (uid) => {
    const data = (await recordRef(uid).get()).data()
    if (data?.erasing === true) return { providers: [] }
    return {
      ...(typeof data?.email === 'string' ? { email: data.email } : {}),
      providers: Array.isArray(data?.providers)
        ? (data.providers as LinkedProvider[])
        : [],
    }
  },
  // Replaces the record with a data-free tombstone: the personal data goes
  // at once, and the tombstone stays so no late write brings it back.
  // Idempotent, so a retry is safe.
  erase: async (uid) => {
    await recordRef(uid).set({ erasing: true })
  },
}

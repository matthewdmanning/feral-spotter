import { getFirestore } from 'firebase-admin/firestore'
import { defineString } from 'firebase-functions/params'

/** Release uses the default database. A dev project sets it in `functions/.env.dev`. */
const FIRESTORE_DATABASE_ID = defineString('FIRESTORE_DATABASE_ID', {
  default: '(default)',
})

/** Use this function to open the Firestore database this deployment targets. */
export const openFirestore = () => getFirestore(FIRESTORE_DATABASE_ID.value())

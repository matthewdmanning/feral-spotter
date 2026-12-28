#!/usr/bin/env node
// Operator-only tooling (#623). Renames location_type/time_type to
// location_source/time_source in stored metadata.json files and Firestore
// submission backups. Deploy the functions first, then build them
// (npm --prefix functions run build). Dry run unless --apply is given.
// Uses Application Default Credentials.
import { createRequire } from 'node:module'
const require = createRequire(
  new URL('../functions/package.json', import.meta.url),
)
const { initializeApp, applicationDefault } = require('firebase-admin/app')
const {
  migrateSubmissionSourceFields,
} = require('../functions/lib/migrations/renameSubmissionSourceFields.js')

const args = process.argv.slice(2)
if (args.some((arg) => arg !== '--apply'))
  throw new Error(
    'Usage: node scripts/migrate-submission-source-fields.mjs [--apply]',
  )
for (const name of [
  'FIREBASE_PROJECT_ID',
  'GCS_BUCKET_NAME',
  'FIRESTORE_DATABASE_ID',
])
  if (!process.env[name])
    throw new Error(`Set ${name} explicitly to the intended target`)

initializeApp({
  credential: applicationDefault(),
  projectId: process.env.FIREBASE_PROJECT_ID,
  storageBucket: process.env.GCS_BUCKET_NAME,
})
const dryRun = !args.includes('--apply')
const report = await migrateSubmissionSourceFields(
  process.env.GCS_BUCKET_NAME,
  { dryRun },
)
process.stdout.write(
  `${dryRun ? 'Would rename' : 'Renamed'}: ${report.metadataFiles} metadata.json, ${report.backups} backups\n`,
)

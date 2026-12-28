import * as fs from 'fs'
import * as path from 'path'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  deleteObject,
  getMetadata,
  listAll,
  type StorageReference,
  ref,
  updateMetadata,
  uploadBytes,
} from 'firebase/storage'
import { deleteDoc, doc, setDoc } from 'firebase/firestore'

// A demo- project runs against the emulators only and needs no real project.
// The rules match every bucket ({bucket}), so the bucket is local too.
const PROJECT_ID = 'demo-feral-spotter'
const BUCKET_URL = `gs://${PROJECT_ID}.appspot.com`
const SMALL_IMAGE = new Uint8Array([1, 2, 3, 4])
const OVERSIZED_IMAGE = new Uint8Array(21 * 1024 * 1024) // over the 20MB cap
const OVERSIZED_DNG = new Uint8Array(101 * 1024 * 1024) // over the 100 MiB DNG cap
const SMALL_JSON = new Uint8Array([0x7b, 0x7d]) // '{}'
const OVERSIZED_JSON = new Uint8Array(257 * 1024) // over the 256KB cap
const OWNER_UID = 'uid-owner'
const JPEG = { contentType: 'image/jpeg' }
const DNG = { contentType: 'image/x-adobe-dng' }
const JSON_TYPE = { contentType: 'application/json' }

let testEnv: RulesTestEnvironment

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    storage: {
      rules: fs.readFileSync(
        path.resolve(__dirname, '../../storage.rules'),
        'utf8',
      ),
    },
    // storage.rules read upload grants from here (#619).
    firestore: {
      rules: fs.readFileSync(
        path.resolve(__dirname, '../../firestore.rules'),
        'utf8',
      ),
    },
  })
})

afterAll(async () => {
  await testEnv.cleanup()
})

beforeEach(() =>
  // Tests that are not about grants hold one for every name they write.
  setGrants({
    ...grantFor('sub-1', [...ALL_TOKENS, 'metadata.json']),
    ...grantFor('sub-counted', ['metadata.json']),
    ...grantFor('sub-new', ['metadata.json']),
  }),
)

afterEach(async () => {
  // clearStorage() only clears the default bucket's root items.
  await testEnv.withSecurityRulesDisabled((context) =>
    clearPrefix(ref(context.storage(BUCKET_URL))),
  )
  await testEnv.clearFirestore()
})

async function clearPrefix(prefix: StorageReference): Promise<void> {
  const { items, prefixes } = await listAll(prefix)
  await Promise.all(items.map((item) => deleteObject(item)))
  await Promise.all(prefixes.map((child) => clearPrefix(child)))
}

const objectAt = (
  uid: string | null,
  name: string,
  claims?: Record<string, unknown>,
) => {
  const context = uid
    ? testEnv.authenticatedContext(uid, claims)
    : testEnv.unauthenticatedContext()
  return ref(context.storage(BUCKET_URL), name)
}
// #486: new bytes need an upload grant, by Submission.
type Grants = Record<string, { e: number; f: string[] }>
const ALL_TOKENS = Array.from({ length: 10 }, (_, i) => [
  `${i}.jpg`,
  `${i}.dng`,
]).flat()
const grantFor = (
  sub: string,
  f = ALL_TOKENS,
  e = Date.now() + 60_000,
): Grants => ({ [sub]: { e, f } })
/** Stores the uid's grant document as admitPhotoUpload does; null removes it. */
const setGrants = (grants: Grants | null, uid = OWNER_UID) =>
  testEnv.withSecurityRulesDisabled(async (context) => {
    const grantDoc = doc(context.firestore(), 'uploadGrants', uid)
    await (grants ? setDoc(grantDoc, { grants }) : deleteDoc(grantDoc))
  })
const photoOf = (uid: string | null, file = 'photo-0.jpg', sub = 'sub-1') =>
  objectAt(uid, `submissions/${OWNER_UID}/${sub}/${file}`)
const metadataOf = (claims?: Record<string, unknown>, sub = 'sub-1') =>
  objectAt(OWNER_UID, `submissions/${OWNER_UID}/${sub}/metadata.json`, claims)

describe('storage.rules — photos', () => {
  it('lets the owner upload a valid image into a slot', async () => {
    await assertSucceeds(uploadBytes(photoOf(OWNER_UID), SMALL_IMAGE, JPEG))
  })

  it('denies an unauthenticated upload and an upload into another uid', async () => {
    await assertFails(uploadBytes(photoOf(null), SMALL_IMAGE, JPEG))
    await assertFails(uploadBytes(photoOf('uid-attacker'), SMALL_IMAGE, JPEG))
  })

  it('rejects an oversized file and a non-image type', async () => {
    await assertFails(uploadBytes(photoOf(OWNER_UID), OVERSIZED_IMAGE, JPEG))
    await assertFails(
      uploadBytes(photoOf(OWNER_UID), SMALL_IMAGE, {
        contentType: 'application/pdf',
      }),
    )
  })

  it('allows an owner DNG in the paired slot and rejects bad DNG writes', async () => {
    await assertSucceeds(
      uploadBytes(photoOf(OWNER_UID, 'photo-0.dng'), SMALL_IMAGE, DNG),
    )
    await assertFails(
      uploadBytes(photoOf(OWNER_UID, 'photo-1.dng'), SMALL_IMAGE, JPEG),
    )
    await assertFails(
      uploadBytes(photoOf(OWNER_UID, 'photo-2.dng'), OVERSIZED_DNG, DNG),
    )
    await assertFails(
      uploadBytes(photoOf('uid-attacker', 'photo-3.dng'), SMALL_IMAGE, DNG),
    )
    await assertFails(
      uploadBytes(photoOf(OWNER_UID, 'photo-10.dng'), SMALL_IMAGE, DNG),
    )
  })

  // The 10-photo cap is the object name: photo-0 … photo-9 only.
  it.each([
    ['photo-9.jpg', true],
    // #487: one JPEG-family name per slot; the type is the contentType.
    ['photo-0.heic', false],
    ['photo-0.jpeg', false],
    ['photo-10.jpg', false],
    ['photo.jpg', false],
    ['3f2a.jpg', false],
    ['photo-1.pdf', false],
  ])('slot name %s allowed: %s', async (file, allowed) => {
    const write = uploadBytes(photoOf(OWNER_UID, file), SMALL_IMAGE, JPEG)
    await (allowed ? assertSucceeds(write) : assertFails(write))
  })

  it('lets a slot be replaced and its customMetadata patched', async () => {
    const photo = photoOf(OWNER_UID)
    await assertSucceeds(uploadBytes(photo, SMALL_IMAGE, JPEG))
    await assertSucceeds(uploadBytes(photo, new Uint8Array([9, 9]), JPEG))
    await assertSucceeds(
      updateMetadata(photo, {
        customMetadata: { photo_time: '2026-08-01T10:00:00.000Z' },
      }),
    )
  })

  it('still rejects a non-image overwrite of a slot', async () => {
    const photo = photoOf(OWNER_UID)
    await assertSucceeds(uploadBytes(photo, SMALL_IMAGE, JPEG))
    await assertFails(
      uploadBytes(photo, SMALL_IMAGE, { contentType: 'text/html' }),
    )
  })

  it('rejects a user_id in metadata that names someone else', async () => {
    const photo = photoOf(OWNER_UID)
    await assertFails(
      uploadBytes(photo, SMALL_IMAGE, {
        ...JPEG,
        customMetadata: { user_id: 'uid-other' },
      }),
    )
    await assertSucceeds(
      uploadBytes(photo, SMALL_IMAGE, {
        ...JPEG,
        customMetadata: { user_id: OWNER_UID },
      }),
    )
    await assertFails(
      updateMetadata(photo, { customMetadata: { user_id: 'uid-other' } }),
    )
  })

  // #267 is deferred: no allowlist gate yet.
  it('lets any authenticated user upload into their own folder', async () => {
    await setGrants(grantFor('sub-1'), 'uid-stranger')
    const stranger = objectAt(
      'uid-stranger',
      'submissions/uid-stranger/sub-1/photo-0.jpg',
    )
    await assertSucceeds(uploadBytes(stranger, SMALL_IMAGE, JPEG))
  })
})

// #486: functions/' admitPhotoUpload is the only issuer of grants, after it
// counts the object against the uid's quota. Without one, no new bytes.
describe('storage.rules — upload grants', () => {
  const at = (file = 'photo-0.jpg', sub = 'sub-1') =>
    photoOf(OWNER_UID, file, sub)

  it('refuses bytes without a live grant for that exact name', async () => {
    await setGrants(null)
    await assertFails(uploadBytes(at(), SMALL_IMAGE, JPEG))
    await setGrants(grantFor('sub-1', ['0.jpg'], Date.now() - 1))
    await assertFails(uploadBytes(at(), SMALL_IMAGE, JPEG))
    await setGrants(grantFor('sub-1', ['0.jpg']))
    await assertSucceeds(uploadBytes(at(), SMALL_IMAGE, JPEG))
    await assertFails(uploadBytes(at('photo-0.dng'), SMALL_IMAGE, DNG))
    await assertFails(uploadBytes(at('photo-1.jpg'), SMALL_IMAGE, JPEG))
    await assertFails(
      uploadBytes(at('photo-0.jpg', 'sub-2'), SMALL_IMAGE, JPEG),
    )
    // A legacy extension is refused even if a token names it.
    await setGrants(grantFor('sub-1', ['0.heic']))
    await assertFails(
      uploadBytes(at('photo-0.heic'), SMALL_IMAGE, {
        contentType: 'image/heic',
      }),
    )
  })

  // #619: the rules read the path owner's document, not anyone's.
  it('opens a folder only with its own uid’s grant document', async () => {
    await setGrants(null)
    await setGrants(grantFor('sub-1'), 'uid-other')
    await assertFails(uploadBytes(at(), SMALL_IMAGE, JPEG))
  })

  it('stores a HEIC photo under the slot .jpg name with its real type (#487)', async () => {
    await assertSucceeds(
      uploadBytes(at(), SMALL_IMAGE, {
        contentType: 'image/heic',
      }),
    )
  })

  it('requires an active photo grant for customMetadata patches', async () => {
    await assertSucceeds(uploadBytes(at(), SMALL_IMAGE, JPEG))
    const patch = { customMetadata: { user_id: OWNER_UID } }
    await setGrants(null)
    await assertFails(updateMetadata(at(), patch))
    await assertFails(uploadBytes(at(), new Uint8Array([9, 9]), JPEG))
    await setGrants(grantFor('sub-1'))
    await assertSucceeds(updateMetadata(at(), patch))
  })

  // Submit writes about 30 camera and location keys; the cap must leave room.
  it('caps customMetadata at 64 keys', async () => {
    await assertSucceeds(uploadBytes(at(), SMALL_IMAGE, JPEG))
    const keys = (count: number) =>
      Object.fromEntries(
        Array.from({ length: count }, (_, i) => [`camera_k${i}`, 'v']),
      )
    await assertSucceeds(updateMetadata(at(), { customMetadata: keys(64) }))
    await assertFails(updateMetadata(at(), { customMetadata: keys(65) }))
  })

  it('keeps a photo stored before #487 patchable', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await uploadBytes(
        ref(
          context.storage(BUCKET_URL),
          `submissions/${OWNER_UID}/sub-1/photo-0.heic`,
        ),
        SMALL_IMAGE,
        { contentType: 'image/heic' },
      )
    })
    await setGrants(grantFor('sub-1', ['0.jpg']))
    await assertSucceeds(
      updateMetadata(at('photo-0.heic'), {
        customMetadata: { user_id: OWNER_UID },
      }),
    )
  })
})

describe('storage.rules — metadata.json', () => {
  it('refuses metadata.json without a grant, even under the cap (#486)', async () => {
    await setGrants(null)
    await assertFails(uploadBytes(metadataOf(), SMALL_JSON, JSON_TYPE))
    await setGrants(grantFor('sub-1', ['0.jpg']))
    await assertFails(uploadBytes(metadataOf(), SMALL_JSON, JSON_TYPE))
  })

  it('accepts JSON, with or without a charset suffix', async () => {
    await assertSucceeds(uploadBytes(metadataOf(), SMALL_JSON, JSON_TYPE))
    await assertSucceeds(
      uploadBytes(metadataOf(), SMALL_JSON, {
        contentType: 'application/json; charset=utf-8',
      }),
    )
  })

  it('rejects another uid, an oversized blob and a non-JSON type', async () => {
    const theirs = objectAt(
      'uid-attacker',
      `submissions/${OWNER_UID}/sub-1/metadata.json`,
    )
    await assertFails(uploadBytes(theirs, SMALL_JSON, JSON_TYPE))
    await assertFails(uploadBytes(metadataOf(), OVERSIZED_JSON, JSON_TYPE))
    await assertFails(
      uploadBytes(metadataOf(), SMALL_JSON, { contentType: 'text/plain' }),
    )
  })

  // #270: functions/ sets submissionCapReached at 250 Submissions.
  it('refuses a new Submission at the cap but lets a counted one be resent', async () => {
    const atCap = { submissionCapReached: true }
    await assertSucceeds(
      uploadBytes(metadataOf(undefined, 'sub-counted'), SMALL_JSON, JSON_TYPE),
    )
    await assertSucceeds(
      uploadBytes(metadataOf(atCap, 'sub-counted'), SMALL_JSON, JSON_TYPE),
    )
    await assertFails(
      uploadBytes(metadataOf(atCap, 'sub-new'), SMALL_JSON, JSON_TYPE),
    )
    await assertSucceeds(
      uploadBytes(
        metadataOf({ submissionCapReached: false }, 'sub-new'),
        SMALL_JSON,
        JSON_TYPE,
      ),
    )
  })
})

describe('storage.rules — deletes (#293)', () => {
  it('lets only the owner delete their objects', async () => {
    await assertSucceeds(uploadBytes(photoOf(OWNER_UID), SMALL_IMAGE, JPEG))
    await assertSucceeds(uploadBytes(metadataOf(), SMALL_JSON, JSON_TYPE))
    await assertFails(deleteObject(photoOf('uid-attacker')))
    await assertFails(deleteObject(photoOf(null)))
    await assertSucceeds(deleteObject(photoOf(OWNER_UID)))
    await assertSucceeds(deleteObject(metadataOf()))
  })
})

describe('service objects remain server-only', () => {
  it.each(['owner', 'other', 'anonymous'])(
    'denies direct upload quota and data export reads/writes for %s',
    async (actor) => {
      // exports/: Download My Data copies, reached only by signed link
      // (ADR-0011).
      const paths = [
        'upload-quota/owner/ledger.json',
        'exports/owner/copy.json',
      ]
      await testEnv.withSecurityRulesDisabled(async (context) => {
        for (const objectPath of paths)
          await uploadBytes(
            ref(context.storage(BUCKET_URL), objectPath),
            SMALL_JSON,
            JSON_TYPE,
          )
      })
      const context =
        actor === 'anonymous'
          ? testEnv.unauthenticatedContext()
          : testEnv.authenticatedContext(actor)
      for (const objectPath of paths) {
        const object = ref(context.storage(BUCKET_URL), objectPath)
        await assertFails(getMetadata(object))
        await assertFails(uploadBytes(object, SMALL_JSON, JSON_TYPE))
        await assertFails(deleteObject(object))
      }
    },
  )
})

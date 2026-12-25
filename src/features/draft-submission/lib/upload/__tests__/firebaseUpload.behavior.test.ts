import {
  deleteObject,
  getMetadata,
  listAll,
  putFile,
  ref,
  updateMetadata,
  uploadString,
} from '@react-native-firebase/storage'
import type { SubmissionApiPayload } from '@/src/shared/types'
import {
  deleteSubmissionUploads,
  finalizeSubmissionPhotoMetadata,
  uploadSubmissionMetadata,
  uploadSubmissionPhoto,
} from '@/src/features/draft-submission/lib/upload/firebaseUpload'
import { getAuth } from '@react-native-firebase/auth'
import {
  hasOpenUploadGrant,
  resetHeldUploadGrants,
} from '@/src/features/draft-submission/lib/upload/uploadAdmission'
import { http, HttpResponse } from 'msw'
import { server } from '@/src/test-utils/mswServer'
import { submissionPhoto } from '@/src/test-utils/photoFixtures'

jest.mock('@/src/shared/config/constants', () => ({
  ...jest.requireActual('@/src/shared/config/constants'),
  UPLOAD_ADMISSION_URL: 'https://admission.test/',
}))

// #486: the admission endpoint is a network boundary (MSW); the ID token is
// the native Auth boundary.
const ADMISSION_URL = 'https://admission.test/'
const getIdToken = jest.fn(async (_force?: boolean) => 'id-token')
/** Request bodies the admission endpoint received, in order. */
let admissions: string[]
const grant = () =>
  HttpResponse.json({ expiresAt: Date.now() + 30 * 60 * 1000 })
/** The next admission request is refused with the quota reason. */
const refuseNextAdmission = () =>
  server.use(
    http.post(
      ADMISSION_URL,
      async ({ request }) => {
        admissions.push(await request.text())
        return HttpResponse.json({ error: 'quota_exceeded' }, { status: 429 })
      },
      { once: true },
    ),
  )
beforeEach(() => {
  resetHeldUploadGrants()
  jest.mocked(getAuth).mockReturnValue({ currentUser: { getIdToken } } as never)
  admissions = []
  server.use(
    http.post(ADMISSION_URL, async ({ request }) => {
      admissions.push(await request.text())
      return grant()
    }),
  )
})

describe('Firebase submission upload behavior', () => {
  it('writes the serialized submission to its owned metadata object as JSON', async () => {
    const payload = { id: 'sub-7', photos: [{ cloud_storage_path: 'p.jpg' }] }

    await uploadSubmissionMetadata(
      payload as unknown as SubmissionApiPayload,
      'user-4',
      'sub-7',
    )

    expect(ref).toHaveBeenCalledWith(
      expect.anything(),
      'submissions/user-4/sub-7/metadata.json',
    )
    expect(uploadString).toHaveBeenCalledWith(
      expect.objectContaining({
        fullPath: 'submissions/user-4/sub-7/metadata.json',
      }),
      JSON.stringify(payload),
      'raw',
      {
        contentType: 'application/json',
        customMetadata: { user_id: 'user-4' },
      },
    )
  })

  it('asks for a metadata grant before writing metadata.json (#486)', async () => {
    refuseNextAdmission()

    await expect(
      uploadSubmissionMetadata(
        { id: 'sub-7' } as unknown as SubmissionApiPayload,
        'user-4',
        'sub-7',
      ),
    ).rejects.toMatchObject({ status: 429, reason: 'quota_exceeded' })
    expect(admissions).toEqual([
      JSON.stringify({ submissionId: 'sub-7', metadata: true }),
    ])
    expect(uploadString).not.toHaveBeenCalled()
  })

  it('preserves existing custom metadata and stamps finalized fields and camera settings', async () => {
    jest.mocked(getMetadata).mockResolvedValueOnce({
      timeCreated: '2026-04-02T03:04:05.000Z',
      customMetadata: { source: 'camera', keep: 'yes' },
    } as never)

    await finalizeSubmissionPhotoMetadata(
      'submissions/user-4/sub-7/photo-0.jpg',
      'user-4',
      34.1,
      -82.2,
      // A camera key can never shadow user_id, which storage.rules checks:
      // every camera entry is prefixed.
      { capture_mode: 'zero_shutter_lag', user_id: 'someone-else' },
    )

    const objectRef = expect.objectContaining({
      fullPath: 'submissions/user-4/sub-7/photo-0.jpg',
    })
    expect(getMetadata).toHaveBeenCalledWith(objectRef)
    expect(admissions).toEqual([
      JSON.stringify({ submissionId: 'sub-7', slot: 0, raw: false }),
    ])
    expect(updateMetadata).toHaveBeenCalledWith(objectRef, {
      customMetadata: {
        source: 'camera',
        keep: 'yes',
        camera_capture_mode: 'zero_shutter_lag',
        camera_user_id: 'someone-else',
        upload_time: '2026-04-02T03:04:05.000Z',
        user_id: 'user-4',
        location_lat: '34.1',
        location_lng: '-82.2',
      },
    })
  })

  it('limits discard cleanup to the user submission folder and continues after individual delete failures', async () => {
    const first = { fullPath: 'submissions/user-4/sub-7/a.jpg' }
    const second = { fullPath: 'submissions/user-4/sub-7/b.jpg' }
    jest
      .mocked(listAll)
      .mockResolvedValueOnce({ items: [first, second], prefixes: [] } as never)
    const failure = new Error('offline')
    jest
      .mocked(deleteObject)
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined as never)
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

    await deleteSubmissionUploads('user-4', 'sub-7')

    expect(listAll).toHaveBeenCalledWith(
      expect.objectContaining({ fullPath: 'submissions/user-4/sub-7' }),
    )
    expect(deleteObject).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenCalledWith(
      '[firebaseUpload] best-effort delete failed for submissions/user-4/sub-7/a.jpg',
      failure,
    )
  })
  it('allows offline discard when listing uploads fails and reports the skipped cleanup', async () => {
    const failure = new Error('listing offline')
    jest.mocked(listAll).mockRejectedValueOnce(failure)
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(
      deleteSubmissionUploads('user-4', 'sub-7'),
    ).resolves.toBeUndefined()

    expect(listAll).toHaveBeenCalledWith(
      expect.objectContaining({ fullPath: 'submissions/user-4/sub-7' }),
    )
    expect(deleteObject).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(
      '[firebaseUpload] best-effort cleanup skipped for submissions/user-4/sub-7',
      failure,
    )
  })
})

// The object path is what storage.rules' ownership check, the photo
// cap (photo-0 … photo-9) and the orphan sweep all key on; the percent
// drives the progress bar.
describe('uploadSubmissionPhoto', () => {
  const photo = (uri: string) =>
    submissionPhoto({
      local_id: 'photo-9',
      uri,
      width: 10,
      height: 10,
      upload_slot: 3,
    })

  // #487: one JPEG-family object per slot, whatever the format.
  it.each([
    ['file:///cache/a.jpg', 'image/jpeg'],
    ['file:///cache/A.JPG', 'image/jpeg'],
    ['file:///cache/a.heic', 'image/heic'],
    ['file:///cache/a.png', 'image/png'],
    ['file:///cache/no-extension', 'image/jpeg'],
  ])('stores %s as the slot photo-3.jpg typed %s', async (uri, type) => {
    const result = await uploadSubmissionPhoto(photo(uri), 'uid-1', 'sub-1')
    const path = 'submissions/uid-1/sub-1/photo-3.jpg'
    expect(putFile).toHaveBeenCalledWith(
      expect.objectContaining({ fullPath: path }),
      uri,
      { contentType: type },
    )
    expect(result).toEqual({
      cloud_storage_path: path,
      cloud_storage_url: 'https://example.com/mock.jpg',
    })
  })

  it('uploads a DNG beside its JPEG and writes reciprocal pair metadata', async () => {
    const result = await uploadSubmissionPhoto(
      { ...photo('file:///cache/a.jpg'), raw_uri: 'file:///cache/a.dng' },
      'uid-1',
      'sub-1',
    )

    expect(putFile).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        fullPath: 'submissions/uid-1/sub-1/photo-3.jpg',
      }),
      'file:///cache/a.jpg',
      {
        contentType: 'image/jpeg',
        customMetadata: {
          paired_dng_path: 'submissions/uid-1/sub-1/photo-3.dng',
        },
      },
    )
    expect(putFile).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        fullPath: 'submissions/uid-1/sub-1/photo-3.dng',
      }),
      'file:///cache/a.dng',
      {
        contentType: 'image/x-adobe-dng',
        customMetadata: {
          paired_jpeg_path: 'submissions/uid-1/sub-1/photo-3.jpg',
        },
      },
    )
    expect(result).toEqual({
      cloud_storage_path: 'submissions/uid-1/sub-1/photo-3.jpg',
      cloud_storage_url: 'https://example.com/mock.jpg',
      raw_cloud_storage_path: 'submissions/uid-1/sub-1/photo-3.dng',
      raw_cloud_storage_url: 'https://example.com/mock.jpg',
    })
  })

  it('repairs the JPEG link when an old uploaded photo still has a local DNG', async () => {
    jest.mocked(getMetadata).mockResolvedValueOnce({
      customMetadata: { source: 'camera' },
    } as never)

    await uploadSubmissionPhoto(
      {
        ...photo('file:///cache/a.jpg'),
        uploaded: true,
        cloud_storage_path: 'submissions/uid-1/sub-1/photo-3.jpg',
        cloud_storage_url: 'jpeg-url',
        raw_uri: 'file:///cache/a.dng',
      },
      'uid-1',
      'sub-1',
    )

    expect(updateMetadata).toHaveBeenCalledWith(
      expect.objectContaining({
        fullPath: 'submissions/uid-1/sub-1/photo-3.jpg',
      }),
      {
        customMetadata: {
          source: 'camera',
          paired_dng_path: 'submissions/uid-1/sub-1/photo-3.dng',
        },
      },
    )
    expect(putFile).toHaveBeenLastCalledWith(
      expect.objectContaining({
        fullPath: 'submissions/uid-1/sub-1/photo-3.dng',
      }),
      'file:///cache/a.dng',
      expect.objectContaining({ contentType: 'image/x-adobe-dng' }),
    )
  })

  // #619: the rules read the grant from Firestore, so no token refresh.
  it('asks for a grant before writing bytes, without refreshing the token', async () => {
    const order: string[] = []
    server.use(
      http.post(
        ADMISSION_URL,
        async ({ request }) => {
          order.push(`admit ${request.url} ${await request.text()}`)
          return grant()
        },
        { once: true },
      ),
    )
    getIdToken.mockImplementation(async (force) => {
      order.push(`token ${String(force)}`)
      return 'id-token'
    })
    jest.mocked(putFile).mockImplementationOnce((() => {
      order.push('putFile')
      return Object.assign(Promise.resolve(), { on: jest.fn() })
    }) as never)

    await uploadSubmissionPhoto(
      { ...photo('file:///cache/a.jpg'), raw_uri: 'file:///cache/a.dng' },
      'uid-1',
      'sub-1',
    )

    expect(order.slice(0, 3)).toEqual([
      'token false',
      'admit https://admission.test/ {"submissionId":"sub-1","slot":3,"raw":true}',
      'putFile',
    ])
    expect(order).not.toContain('token true')
  })

  it('knows which Submission holds a grant, until it expires', async () => {
    await uploadSubmissionPhoto(photo('file:///cache/a.jpg'), 'uid-1', 'sub-1')
    expect(hasOpenUploadGrant('sub-1')).toBe(true)
    expect(hasOpenUploadGrant('sub')).toBe(false)

    jest.spyOn(Date, 'now').mockReturnValue(Number.MAX_SAFE_INTEGER)
    expect(hasOpenUploadGrant('sub-1')).toBe(false)
  })

  it('asks again once when the token lost its grant', async () => {
    jest.mocked(putFile).mockImplementationOnce((() =>
      Object.assign(
        Promise.reject(
          Object.assign(new Error('denied'), {
            code: 'storage/unauthorized',
          }),
        ),
        { on: jest.fn() },
      )) as never)

    await uploadSubmissionPhoto(photo('file:///cache/a.jpg'), 'uid-1', 'sub-1')

    expect(admissions).toHaveLength(2)
    expect(putFile).toHaveBeenCalledTimes(2)
  })

  it('writes nothing when the quota refuses the grant', async () => {
    refuseNextAdmission()

    await expect(
      uploadSubmissionPhoto(photo('file:///cache/a.jpg'), 'uid-1', 'sub-1'),
    ).rejects.toMatchObject({ status: 429, reason: 'quota_exceeded' })
    expect(putFile).not.toHaveBeenCalled()
  })

  it('refuses a photo with no slot rather than write a name the rules deny', async () => {
    await expect(
      uploadSubmissionPhoto(
        { ...photo('file:///cache/a.jpg'), upload_slot: undefined },
        'uid-1',
        'sub-1',
      ),
    ).rejects.toThrow('has no slot')
    expect(putFile).not.toHaveBeenCalled()
  })

  it('reports progress as a percent of bytes sent', async () => {
    jest.mocked(putFile).mockImplementationOnce(() => {
      const task = Promise.resolve() as Promise<void> & {
        on: (event: string, handler: (s: object) => void) => void
      }
      task.on = (_event, handler) =>
        handler({ bytesTransferred: 250, totalBytes: 1000 })
      return task as never
    })
    const onProgress = jest.fn()
    await uploadSubmissionPhoto(
      photo('file:///cache/a.jpg'),
      'uid-1',
      'sub-1',
      onProgress,
    )
    expect(onProgress).toHaveBeenCalledWith(25)
  })
})

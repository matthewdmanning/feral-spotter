/**
 * #623: a photo file carries its Sighting metadata after the real ExifTool
 * writes it. This catches a broken namespace config, a struct ExifTool will
 * not accept, or a box placed in the wrong spot.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { buildEmbeddedPhotoTags } from '../embeddedTags'
import { openPhotoMetadataTool, writePhotoTags } from '../embedPhotoMetadata'

const OWNER = { uid: 'uid-owner', submissionId: 'sub-1' }
const prefix = `submissions/${OWNER.uid}/${OWNER.submissionId}/`
const jpegPath = `${prefix}photo-0.jpg`
const dngPath = `${prefix}photo-0.dng`

const metadata = {
  submission: {
    location_source: 'device',
    time_source: 'device',
    latitude: 35.1,
    longitude: -82.4,
    accuracy: 8,
    manual_time: '2026-12-01T00:00:00.000Z',
    report_injured: true,
  },
  cats: [
    {
      local_id: 'cat-a',
      age: 'adult',
      ear_tipped: 'yes',
      color: 'orange',
      profile_photo_local_id: 'photo-a',
      boxes: [
        {
          photo_local_id: 'photo-a',
          cloud_storage_path: jpegPath,
          // Corners, y down: left 0.1, top 0.2, right 0.5, bottom 0.6.
          lowerLeftX: 0.1,
          lowerLeftY: 0.6,
          upperRightX: 0.5,
          upperRightY: 0.2,
        },
      ],
    },
  ],
  photo_paths: [jpegPath],
  photo_ids: [{ path: jpegPath, photo_id: 'photo-a' }],
  photo_pairs: [{ jpeg_path: jpegPath, dng_path: dngPath }],
  photo_times: [
    { path: jpegPath, time_source: 'capture', time: '2026-12-26T15:04:05Z' },
  ],
  photo_locations: [{ path: jpegPath, latitude: 35.1, longitude: -82.4 }],
}

let folder: string
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'embed-test-'))
})
afterAll(async () => {
  await openPhotoMetadataTool().end()
  await rm(folder, { recursive: true, force: true })
})

it('writes the Sighting fields and a centered Pet region into a JPEG', async () => {
  const file = join(folder, 'photo-0.jpg')
  await writeFile(
    file,
    await sharp({
      create: { width: 40, height: 20, channels: 3, background: 'gray' },
    })
      .jpeg()
      .toBuffer(),
  )
  await writePhotoTags(
    file,
    buildEmbeddedPhotoTags(metadata, jpegPath, OWNER, {
      width: 40,
      height: 20,
    }),
  )

  const read = (await openPhotoMetadataTool().read(file, {
    readArgs: ['-struct', '-G1'],
  })) as unknown as Record<string, unknown>
  expect(read).toMatchObject({
    'XMP-feral:PhotoID': 'photo-a',
    'XMP-feral:SubmissionID': 'sub-1',
    'XMP-feral:UserID': 'uid-owner',
    'XMP-feral:PairedFile': 'photo-0.dng',
    'XMP-feral:TimeSource': 'capture',
    'XMP-feral:LocationSource': 'device',
    'XMP-feral:Latitude': 35.1,
    'XMP-feral:LocationAccuracy': 8,
  })
  expect(JSON.stringify(read)).not.toMatch(/manual_time|ManualTime|Injured/i)
  const { RegionList, AppliedToDimensions } = read['XMP-mwg-rs:RegionInfo'] as {
    RegionList: Record<string, unknown>[]
    AppliedToDimensions: unknown
  }
  expect(AppliedToDimensions).toMatchObject({ W: 40, H: 20, Unit: 'pixel' })
  expect(RegionList).toHaveLength(1)
  const [region] = RegionList
  expect(region).toMatchObject({ Type: 'Pet', Name: 'cat-a' })
  const area = region.Area as Record<string, number>
  expect(area.X).toBeCloseTo(0.3)
  expect(area.Y).toBeCloseTo(0.4)
  expect(area.W).toBeCloseTo(0.4)
  expect(area.H).toBeCloseTo(0.4)
  expect(JSON.stringify(region.Extensions)).toMatch(/orange/)
})

it('gives the DNG its JPEG id, time and location, but no regions', () => {
  const tags = buildEmbeddedPhotoTags(metadata, dngPath, OWNER)
  expect(tags).toMatchObject({
    'XMP-feral:PhotoID': 'photo-a',
    'XMP-feral:PhotoTime': '2026-12-26T15:04:05Z',
    'XMP-feral:Latitude': 35.1,
    'XMP-feral:PairedFile': 'photo-0.jpg',
  })
  expect(tags).not.toHaveProperty('RegionInfo')
})

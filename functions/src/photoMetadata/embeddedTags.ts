/**
 * #623: the Sighting metadata each photo file carries, so a downloaded photo
 * still says when, where and which cats. metadata.json stays the Sighting
 * record: only it holds the full photo set and each cat's photos.
 *
 * Everything goes in XMP. Camera-written EXIF is never rewritten
 * (docs/agents/domain.md, Photo EXIF). Fields live in the XMP-feral
 * namespace (functions/exiftool/photo-metadata.config). Boxes are copied as
 * uploaded, unconverted; their consumer converts them to a training format.
 * Left out on purpose: report_injured, manual_time.
 */

/** metadata.json as parsed JSON. Its shape is the client's, so every field is checked. */
type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown) =>
  typeof value === 'string' && value.length > 0 ? value : undefined
const finite = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined
const records = (value: unknown): Json[] =>
  Array.isArray(value) ? value.filter(isRecord) : []
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** Box corners as uploaded (src/shared/types/BoundingBox.ts). */
const BOX_FIELDS = [
  'lowerLeftX',
  'lowerLeftY',
  'upperRightX',
  'upperRightY',
] as const

/** Cat fields copied into each of its CatBoxes entries, by struct field. */
const CAT_TAGS: Readonly<Record<string, string>> = {
  age: 'CatAge',
  ear_tipped: 'CatEarTipped',
  owned_domesticated: 'CatOwned',
  pattern: 'CatPattern',
  hair_length: 'CatHairLength',
  color: 'CatColor',
  second_color: 'CatSecondColor',
  sex: 'CatSex',
  health_label: 'CatHealth',
}

/** Use this function to copy one box as uploaded, with its cat's fields. */
function createCatBox(cat: Json, box: Json): Json {
  const entry: Json = {}
  for (const field of BOX_FIELDS) entry[field] = box[field]
  const catId = text(cat.local_id)
  if (catId) entry.CatID = catId
  for (const [field, tag] of Object.entries(CAT_TAGS)) {
    const value = text(cat[field])
    if (value) entry[tag] = value
  }
  return entry
}

/**
 * Use this function to build the XMP tags for one photo of a Submission.
 * `path` is a JPEG-family path from photo_paths or a DNG from photo_pairs.
 * A DNG shares its JPEG's id, time and location but gets no boxes: boxes
 * were drawn on the JPEG, whose framing the DNG may not share.
 */
export function buildEmbeddedPhotoTags(
  metadata: Json,
  path: string,
  owner: { uid: string; submissionId: string },
): Json {
  const submission = isRecord(metadata.submission) ? metadata.submission : {}
  const isRaw = path.endsWith('.dng')
  const pair = records(metadata.photo_pairs).find(
    (entry) => entry.jpeg_path === path || entry.dng_path === path,
  )
  const jpegPath = isRaw ? text(pair?.jpeg_path) : path
  const partner = text(isRaw ? pair?.jpeg_path : pair?.dng_path)
  const forPhoto = (list: unknown) =>
    records(list).find((entry) => entry.path === jpegPath)
  const time = forPhoto(metadata.photo_times)
  const location = forPhoto(metadata.photo_locations)

  const tags: Json = {
    'XMP-feral:PhotoID': text(forPhoto(metadata.photo_ids)?.photo_id),
    'XMP-feral:SubmissionID': owner.submissionId,
    'XMP-feral:UserID': owner.uid,
    'XMP-feral:PairedFile': partner && fileName(partner),
    'XMP-feral:PhotoTime': text(time?.time),
    'XMP-feral:TimeSource': text(time?.time_source),
    'XMP-feral:LocationSource': text(submission.location_source),
    'XMP-feral:Latitude': finite(location?.latitude),
    'XMP-feral:Longitude': finite(location?.longitude),
    'XMP-feral:LocationAccuracy': finite(submission.accuracy),
    'XMP-feral:Address': text(submission.address),
  }

  if (!isRaw) {
    const catBoxes = records(metadata.cats).flatMap((cat) =>
      records(cat.boxes)
        .filter((box) => box.cloud_storage_path === path)
        .map((box) => createCatBox(cat, box)),
    )
    if (catBoxes.length > 0) tags['XMP-feral:CatBoxes'] = catBoxes
  }
  return Object.fromEntries(
    Object.entries(tags).filter(([, value]) => value !== undefined),
  )
}

/** Use this function to list every photo file a Submission's metadata.json names. */
export function listSubmissionPhotoPaths(metadata: Json): string[] {
  const jpegs = Array.isArray(metadata.photo_paths)
    ? metadata.photo_paths.filter((path): path is string => !!text(path))
    : []
  const dngs = records(metadata.photo_pairs)
    .map((pair) => text(pair.dng_path))
    .filter((path): path is string => path !== undefined)
  return [...new Set([...jpegs, ...dngs])]
}

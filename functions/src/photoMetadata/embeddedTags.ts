/**
 * #623: the Sighting metadata each photo file carries, so a downloaded photo
 * still says when, where and which cats. metadata.json stays the Sighting
 * record: only it holds the full photo set and each cat's photos.
 *
 * Everything goes in XMP. Camera-written EXIF is never rewritten
 * (docs/agents/domain.md, Photo EXIF). Fields live in the XMP-feral
 * namespace (functions/exiftool/photo-metadata.config); boxes are MWG
 * regions of type Pet. Left out on purpose: report_injured, manual_time.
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
/** Six places is under a pixel at 100 MP and keeps float noise out of the XMP. */
const round = (value: number) => Math.round(value * 1e6) / 1e6

/** A photo's size as a viewer that applies EXIF Orientation shows it. */
export interface DisplayedSize {
  width: number
  height: number
}

/** Cat fields copied into each of its regions, by XMP-feral tag. */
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

/**
 * Use this function to turn one box into an MWG region. Boxes are corners,
 * normalized to the displayed photo, y down (src/shared/types/BoundingBox.ts).
 * An MWG area is its center plus width and height: ExifTool's
 * convert_regions.config computes X = left + W/2.
 */
function createCatRegion(cat: Json, box: Json): Json | undefined {
  const left = finite(box.lowerLeftX)
  const top = finite(box.upperRightY)
  const right = finite(box.upperRightX)
  const bottom = finite(box.lowerLeftY)
  if (left === undefined || top === undefined) return undefined
  if (right === undefined || bottom === undefined) return undefined
  if (left < 0 || top < 0 || right > 1 || bottom > 1) return undefined
  if (right <= left || bottom <= top) return undefined

  const catId = text(cat.local_id)
  const extensions: Json = {}
  if (catId) extensions['XMP-feral:CatID'] = catId
  for (const [field, tag] of Object.entries(CAT_TAGS)) {
    const value = text(cat[field])
    if (value) extensions[`XMP-feral:${tag}`] = value
  }
  if (
    text(cat.profile_photo_local_id) !== undefined &&
    cat.profile_photo_local_id === box.photo_local_id
  )
    // exiftool-vendored cannot encode a JS boolean; XMP booleans are text.
    extensions['XMP-feral:CatProfilePhoto'] = 'True'
  return {
    Type: 'Pet',
    ...(catId && { Name: catId }),
    Area: {
      X: round((left + right) / 2),
      Y: round((top + bottom) / 2),
      W: round(right - left),
      H: round(bottom - top),
      Unit: 'normalized',
    },
    Extensions: extensions,
  }
}

/**
 * Use this function to build the XMP tags for one photo of a Submission.
 * `path` is a JPEG-family path from photo_paths or a DNG from photo_pairs.
 * A DNG shares its JPEG's id, time and location but gets no regions: boxes
 * were drawn on the JPEG, whose framing the DNG may not share.
 */
export function buildEmbeddedPhotoTags(
  metadata: Json,
  path: string,
  owner: { uid: string; submissionId: string },
  displayedSize?: DisplayedSize,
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
    const regions = records(metadata.cats).flatMap((cat) =>
      records(cat.boxes)
        .filter((box) => box.cloud_storage_path === path)
        .map((box) => createCatRegion(cat, box))
        .filter(isRecord),
    )
    if (regions.length > 0)
      tags.RegionInfo = {
        ...(displayedSize && {
          AppliedToDimensions: {
            W: displayedSize.width,
            H: displayedSize.height,
            Unit: 'pixel',
          },
        }),
        RegionList: regions,
      }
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

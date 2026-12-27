import AVFoundation
import Foundation
import ImageIO

/**
 Shrinks a ProRAW file that is too large to upload. A quality below 1 makes
 AVFoundation use its 8-bit lossy compression; these are the values Apple shows
 for it (WWDC21, "Capture and process ProRAW images").
 */
private final class LossyProRAWCustomizer: NSObject,
  AVCapturePhotoFileDataRepresentationCustomizer {
  func replacementAppleProRAWCompressionSettings(
    for photo: AVCapturePhoto,
    defaultSettings: [String: Any],
    maximumBitDepth: Int
  ) -> [String: Any] {
    [
      AVVideoAppleProRAWBitDepthKey: min(8, maximumBitDepth),
      AVVideoQualityKey: 0.90
    ]
  }
}

/**
 One capture, one settlement.

 `didFinishProcessingPhoto` arrives once per file: the JPEG and, for a RAW+JPEG
 capture, the DNG, in no set order. Each is buffered. `didFinishCaptureFor` is
 AVFoundation's terminal callback: it arrives even when no photo was produced,
 and settles with what was buffered. The view can also settle a capture from
 outside, when the session stops or the view is recycled and AVFoundation may
 never deliver the terminal callback.

 The JPEG is the photo. A DNG that fails costs only the DNG; a JPEG that fails
 fails the capture, as `RawJpegSettlement.kt` does on Android.

 Every path goes through `settle`, which fires the completion exactly once under
 a lock. A failure deletes every file already written.
 */
final class NativePhotoCaptureDelegate: NSObject, AVCapturePhotoCaptureDelegate {
  /// The app and `storage.rules` refuse a DNG of this size or more. Keep equal
  /// to `MAX_RAW_PHOTO_BYTES` in `src/shared/config/submissionLimits.ts`.
  private static let rawByteLimit = 64 * 1024 * 1024

  private let requestedSettings: [String: String]
  private let expectsRaw: Bool
  private let completion: (Result<CapturedPhoto, Error>) -> Void
  private let settlementLock = NSLock()
  private var processedResult: Result<CapturedPhoto, Error>?
  private var savedRaw: CapturedPhoto.Raw?
  private var hasSettled = false

  init(
    requestedSettings: [String: String],
    expectsRaw: Bool,
    completion: @escaping (Result<CapturedPhoto, Error>) -> Void
  ) {
    self.requestedSettings = requestedSettings
    self.expectsRaw = expectsRaw
    self.completion = completion
  }

  /// Fires the completion once. Callable from any thread; later calls are dropped.
  func settle(_ result: Result<CapturedPhoto, Error>) {
    settlementLock.lock()
    if hasSettled {
      settlementLock.unlock()
      return
    }
    hasSettled = true
    var orphanedURLs: [URL] = []
    if case .failure = result {
      if case .success(let photo)? = processedResult { orphanedURLs.append(photo.jpegURL) }
      if let savedRaw { orphanedURLs.append(savedRaw.url) }
    }
    settlementLock.unlock()
    orphanedURLs.forEach(Self.remove)
    completion(result)
  }

  private func buffer(_ result: Result<CapturedPhoto, Error>) {
    settlementLock.lock()
    defer { settlementLock.unlock() }
    guard !hasSettled, processedResult == nil else {
      if case .success(let photo) = result { Self.remove(photo.jpegURL) }
      return
    }
    processedResult = result
  }

  private func buffer(_ raw: CapturedPhoto.Raw) {
    settlementLock.lock()
    defer { settlementLock.unlock() }
    guard !hasSettled, savedRaw == nil else {
      Self.remove(raw.url)
      return
    }
    savedRaw = raw
  }

  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didFinishProcessingPhoto photo: AVCapturePhoto,
    error: Error?
  ) {
    if photo.isRawPhoto {
      // A lost DNG shows as `delivered_format` = `jpeg` beside an
      // `output_format` of `raw_jpeg`.
      if error == nil, let raw = saveRaw(photo) { buffer(raw) }
      return
    }

    if let error {
      buffer(.failure(error))
      return
    }

    guard let data = photo.fileDataRepresentation() else {
      buffer(.failure(NativeCameraError.photoDataUnavailable))
      return
    }

    do {
      let url = try Self.write(data, extension: "jpg")
      let dimensions = photo.resolvedSettings.photoDimensions
      buffer(
        .success(
          CapturedPhoto(
            jpegURL: url,
            width: Int(dimensions.width),
            height: Int(dimensions.height),
            requestedSettings: requestedSettings,
            exposure: Self.exposure(of: photo)
          )
        )
      )
    } catch {
      buffer(.failure(error))
    }
  }

  /** Use this function to settle the buffered result and clean up once the capture ends. */
  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didFinishCaptureFor resolvedSettings: AVCaptureResolvedPhotoSettings,
    error: Error?
  ) {
    settlementLock.lock()
    let buffered = processedResult
    let raw = savedRaw
    settlementLock.unlock()

    if case .success(var photo)? = buffered, error == nil || expectsRaw {
      // With RAW+JPEG, the error can be the DNG's alone; the JPEG is still good.
      photo.raw = raw
      settle(.success(photo))
      return
    }
    if let error {
      settle(.failure(error))
      return
    }
    settle(buffered ?? .failure(NativeCameraError.captureInterrupted))
  }

  /// The DNG, or nil when it cannot be made, written, or brought under the limit.
  private func saveRaw(_ photo: AVCapturePhoto) -> CapturedPhoto.Raw? {
    // Each file can pass 64 MB, so the lossless one is released before the
    // lossy one is made.
    if let lossless = autoreleasepool(invoking: {
      writeRaw(photo.fileDataRepresentation(), compression: "lossless")
    }) {
      return lossless
    }
    return autoreleasepool {
      writeRaw(
        photo.fileDataRepresentation(with: LossyProRAWCustomizer()),
        compression: "lossy"
      )
    }
  }

  private func writeRaw(_ data: Data?, compression: String) -> CapturedPhoto.Raw? {
    guard let data, data.count < Self.rawByteLimit,
          let url = try? Self.write(data, extension: "dng") else {
      return nil
    }
    return CapturedPhoto.Raw(url: url, byteCount: data.count, compression: compression)
  }

  private static func exposure(of photo: AVCapturePhoto) -> [String: String] {
    let exif = photo.metadata[kCGImagePropertyExifDictionary as String] as? [String: Any]
    let seconds = exif?[kCGImagePropertyExifExposureTime as String] as? NSNumber
    let isoRatings = exif?[kCGImagePropertyExifISOSpeedRatings as String] as? [NSNumber]
    return CaptureExposure.settings(
      exposureSeconds: seconds?.doubleValue,
      iso: isoRatings?.first?.intValue
    )
  }

  private static func write(_ data: Data, extension fileExtension: String) throws -> URL {
    let url = FileManager.default.temporaryDirectory
      .appendingPathComponent(UUID().uuidString)
      .appendingPathExtension(fileExtension)
    do {
      try data.write(to: url, options: .atomic)
      return url
    } catch {
      remove(url)
      throw error
    }
  }

  private static func remove(_ url: URL) {
    try? FileManager.default.removeItem(at: url)
  }
}

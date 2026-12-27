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
 capture, the DNG, in no set order. The JPEG is written at once. The DNG is slow
 to make, so it is only held until `didFinishCaptureFor`: the JPEG never waits
 behind it. `didFinishCaptureFor` is AVFoundation's terminal callback: it
 arrives even when no photo was produced, and settles with what there is.

 The view calls `interrupt` when the session stops or the view is recycled,
 because AVFoundation may then never deliver the terminal callback. A JPEG that
 is already written is kept, without its DNG.

 The JPEG is the photo. A DNG that fails costs only the DNG; a JPEG that fails
 fails the capture, as `RawJpegSettlement.kt` does on Android.

 Every path goes through `settle`, which fires the completion exactly once under
 a lock. A failure deletes the JPEG if one was written.
 */
final class NativePhotoCaptureDelegate: NSObject, AVCapturePhotoCaptureDelegate {
  /// The app and `storage.rules` refuse a DNG of this size or more. Keep equal
  /// to `MAX_RAW_PHOTO_BYTES` in `src/shared/config/submissionLimits.ts`.
  private static let rawByteLimit = 64 * 1024 * 1024

  /// Apple gives about 75 MB for a 48 MP ProRAW file, so about 1.5 bytes for
  /// each pixel (support.apple.com/119916).
  private static let losslessBytesPerPixel = 1.5

  private let requestedSettings: [String: String]
  private let expectsRaw: Bool
  private let completion: (Result<CapturedPhoto, Error>) -> Void
  private let settlementLock = NSLock()
  private var processedResult: Result<CapturedPhoto, Error>?
  private var pendingRaw: AVCapturePhoto?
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

  /// Ends the capture from outside. Callable from any thread.
  func interrupt(with error: Error) {
    settlementLock.lock()
    let buffered = processedResult
    settlementLock.unlock()
    settle(buffered ?? .failure(error))
  }

  /// Fires the completion once. False when the capture had already settled.
  @discardableResult
  private func settle(_ result: Result<CapturedPhoto, Error>) -> Bool {
    settlementLock.lock()
    if hasSettled {
      settlementLock.unlock()
      return false
    }
    hasSettled = true
    pendingRaw = nil
    let buffered = processedResult
    settlementLock.unlock()
    if case .failure = result, case .success(let photo)? = buffered {
      Self.remove(photo.jpegURL)
    }
    completion(result)
    return true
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

  private func hold(_ raw: AVCapturePhoto) {
    settlementLock.lock()
    defer { settlementLock.unlock() }
    if !hasSettled, pendingRaw == nil { pendingRaw = raw }
  }

  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didFinishProcessingPhoto photo: AVCapturePhoto,
    error: Error?
  ) {
    if photo.isRawPhoto {
      // A lost DNG shows as `delivered_format` = `jpeg` beside an
      // `output_format` of `raw_jpeg`.
      if error == nil { hold(photo) }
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

  /** Use this function to make the DNG and settle the capture once it ends. */
  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didFinishCaptureFor resolvedSettings: AVCaptureResolvedPhotoSettings,
    error: Error?
  ) {
    settlementLock.lock()
    let buffered = processedResult
    let heldRaw = pendingRaw
    pendingRaw = nil
    settlementLock.unlock()

    if case .success(var photo)? = buffered, error == nil || expectsRaw {
      // With RAW+JPEG, the error can be the DNG's alone; the JPEG is still good.
      photo.raw = heldRaw.flatMap(saveRaw)
      if !settle(.success(photo)), let raw = photo.raw {
        // Interrupted while the DNG was being made: the JPEG went without it.
        Self.remove(raw.url)
      }
      return
    }
    if let error {
      settle(.failure(error))
      return
    }
    settle(buffered ?? .failure(NativeCameraError.captureInterrupted))
  }

  /**
   The DNG, or nil when it cannot be made, written, or brought under the limit.

   A size that would not fit without loss, such as 48 MP, goes straight to lossy:
   making the lossless file first would double the time and be thrown away.
   */
  private func saveRaw(_ photo: AVCapturePhoto) -> CapturedPhoto.Raw? {
    let dimensions = photo.resolvedSettings.rawPhotoDimensions
    let pixels = Double(dimensions.width) * Double(dimensions.height)
    if pixels * Self.losslessBytesPerPixel < Double(Self.rawByteLimit) {
      // Released before a lossy one is made, so only one is in memory.
      let lossless = autoreleasepool {
        writeRaw(photo.fileDataRepresentation(), compression: "lossless")
      }
      if let lossless { return lossless }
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

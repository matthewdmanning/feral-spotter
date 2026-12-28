import Foundation

/**
 One saved capture. `jpegURL` is the photo; `raw` is the DNG written beside it,
 if one was kept. Both are temporary files until the app moves or deletes them.
 */
struct CapturedPhoto {
  struct Raw {
    let url: URL
    let byteCount: Int
    /// `lossless`, or `lossy` when the lossless file was too large to upload.
    let compression: String
  }

  let jpegURL: URL
  let width: Int
  let height: Int
  /// What the capture was asked to run with, by name.
  let requestedSettings: [String: String]
  /// What the photo was actually exposed at (`CaptureExposure`).
  let exposure: [String: String]
  var raw: Raw?

  var deliveredFormat: String { raw == nil ? "jpeg" : "raw_jpeg" }

  /// Written to the photo's Storage metadata as `camera_<key>`. Strings only.
  var captureSettings: [String: String] {
    var settings = requestedSettings.merging(exposure) { _, actual in actual }
    settings["delivered_format"] = deliveredFormat
    settings["output_width"] = String(width)
    settings["output_height"] = String(height)
    if let raw {
      settings["raw_format"] = "apple_proraw"
      settings["raw_compression"] = raw.compression
    }
    return settings
  }

  /// The JavaScript result. The keys are the contract in `src/types.ts`.
  var resultMap: [String: Any] {
    var result: [String: Any] = [
      "uri": jpegURL.absoluteString,
      "width": width,
      "height": height,
      "captureSettings": captureSettings
    ]
    if let raw { result["rawUri"] = raw.url.absoluteString }
    return result
  }
}

import Foundation

/**
 The exposure one saved photo was taken with, for its capture settings. The
 values come from the photo's own EXIF metadata, so they describe the frame
 that was saved, not what the session asked for.

 It takes plain numbers, and the names, units and rules match
 `CaptureExposure.kt`, so photos from the two platforms can be compared.
 */
enum CaptureExposure {
  /// EXIF stores ISO in 16 bits; the top value means "this or higher", not a reading.
  private static let isoOverflow = 65_535

  /// A value the photo does not carry is left out: no value here could stand for it.
  static func settings(exposureSeconds: Double?, iso: Int?) -> [String: String] {
    var settings: [String: String] = [:]
    if let exposureSeconds, exposureSeconds.isFinite, exposureSeconds > 0 {
      let microseconds = Int64((exposureSeconds * 1_000_000).rounded())
      if microseconds > 0 { settings["exposure_time_us"] = String(microseconds) }
    }
    if let iso, iso > 0, iso < isoOverflow {
      settings["iso"] = String(iso)
    }
    return settings
  }
}

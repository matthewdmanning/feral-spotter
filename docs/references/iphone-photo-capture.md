# Reference: iPhone photo capture

General reference. Not project rules. Covers AVFoundation still capture: photo sizes, zero shutter lag, rapid capture, buffer preparation and Apple ProRAW.

Evidence: the Apple transcripts, documentation and support page below were read on 2026-12-27. Nothing here was measured on a device. "Not stated" means that none of these sources says it.

## Capture types

- **Processed:** the default. JPEG or HEIC after the full photo pipeline.[^raw-article]
- **Exposure-bracketed:** several frames at different exposures.[^wwdc26-304]
- **Bayer RAW:** sensor data. It skips the multi-frame processing.[^raw-article] Single-camera devices only.[^wwdc21-10160]
- **Apple ProRAW:** a DNG that keeps much of the multi-frame processing.[^raw-article] It also works on dual, dual-wide and triple cameras.[^wwdc21-10160]

## Photo size and quality priority

| Finding                                                                                                            | Source          |
| ------------------------------------------------------------------------------------------------------------------ | --------------- |
| Of the session presets, only `.photo` supports 24 MP and 48 MP.                                                    | [^wwdc26-304]   |
| 12 MP works with `.speed`, `.balanced` and `.quality`.                                                             | [^wwdc26-304]   |
| 48 MP needs `.balanced` or `.quality`.                                                                             | [^wwdc26-304]   |
| 18 MP and 24 MP are multi-frame images and need `.quality`.                                                        | [^wwdc26-304]   |
| `maxPhotoDimensions` is a request, not a guarantee. Read the real size from the resolved settings.                 | [^wwdc26-304]   |
| The per-photo value must be one the active format supports, and no larger than the output's value.                 | [^doc-settings] |
| The per-photo quality priority must not pass the output's `maxPhotoQualityPrioritization`, or AVFoundation throws. | [^wwdc21-10247] |
| Finish configuring the photo output before `commitConfiguration()`. A later change causes a long pipeline rebuild. | [^wwdc26-304]   |
| Size and quality can still change per photo without a rebuild, within the output's limits.                         | [^wwdc26-304]   |
| Setting `activeFormat` by hand changes the session preset to `inputPriority`.                                      | [^doc-format]   |
| When you set a format by hand for best quality, choose one where `isHighestPhotoQualitySupported` is true.         | [^doc-highest]  |

## Zero shutter lag

- The camera keeps a rolling buffer of recent frames and uses frames from the moment of the tap.[^wwdc23-10105]
- It is on by default for apps linked on iOS 17 or later, on presets and formats where `isHighestPhotoQualitySupported` is true. Set `isZeroShutterLagEnabled = false` to opt out.[^wwdc23-10105]
- It does not apply to flash, manual exposure, bracketed captures or constituent photo delivery.[^wwdc23-10105]
- Call `capturePhoto` soon after the tap. The buffer reaches back in time, so a delay can bring camera shake into the photo.[^wwdc23-10105]
- Whether it applies to ProRAW: not stated.

## Rapid capture

Turn these on in order: zero shutter lag, responsive capture, fast capture prioritization. Check each `is…Supported` flag first.[^wwdc23-10105]

| Feature                     | What it does                                                                               | Limits                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Responsive capture          | A photo can start while the last one is processed. Callbacks of two photos can interleave. | Needs zero shutter lag. Raises peak memory. A12 or newer.[^wwdc23-10105]                    |
| Fast capture prioritization | On quick repeat shots, lowers `.quality` towards `.balanced`.                              | Off by default. A12 or newer. Effect on `.balanced` or `.speed`: not stated.[^wwdc23-10105] |
| Deferred processing         | Delivers a light proxy at once. The Photos library makes the final image later.            | iPhone 11 Pro or newer. Needs photo library write access.[^wwdc23-10105]                    |

- iOS 27 on iPhone 16 and iPhone 17 also defers the processing of balanced fast captures.[^wwdc26-304]
- Pixel-buffer and metadata edits to a deferred proxy do not reach the final photo.[^wwdc23-10105]
- Deferred processing does not suit an app that uploads the file itself: the final image exists only in the Photos library. This is an inference, not an Apple statement.
- Whether these three work with ProRAW: not stated. Check the support flags after ProRAW is enabled.

### When the next photo can start

- `captureReadiness` reports: session not running, ready, not ready momentarily, waiting for capture, or waiting for processing.[^wwdc23-10105]
- Observe that property, or use `AVCapturePhotoOutputReadinessCoordinator`. Its delegate is called on the main queue.[^wwdc26-304][^doc-coordinator]
- Disable the shutter in every not-ready state. Queued taps cause long shutter lag.[^wwdc23-10105]

## Preparing buffers

- RAW captures need extra buffers. Call `setPreparedPhotoSettingsArray` with matching settings so that the first photo does not wait for them.[^doc-prepare]
- Without a call, only the default photo settings are prepared.[^doc-prepare]
- Never reuse the prepared settings object for a capture. Make a new one that matches.[^wwdc26-304]
- It can be called before `startRunning()`. Prepared settings persist across session stops and configuration changes.[^doc-prepare]
- An empty array gives the buffers back.[^doc-prepare]

## Apple ProRAW

| Finding                                                                                                                        | Source                        |
| ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| iPhone 12 Pro and later Pro models. 48 MP from iPhone 14 Pro.                                                                  | [^support-proraw]             |
| Check `isAppleProRAWSupported` after the output joins a session that has a camera.                                             | [^raw-article]                |
| Set `isAppleProRAWEnabled` before `startRunning()`. Later, it causes a long pipeline rebuild.                                  | [^doc-proraw]                 |
| It needs a format with the highest photo quality. The `.photo` preset gives one.                                               | [^wwdc21-10160]               |
| It accepts `.balanced` and `.quality`.                                                                                         | [^wwdc21-10160]               |
| Size: about 25 MB at 12 MP and 75 MB at 48 MP.                                                                                 | [^support-proraw]             |
| One hands-on test shows an 80.4 MB file at 48 MP. No Apple maximum was found.                                                  | [^macrumors-size]             |
| Lossless by default. A quality below 1 switches to 8-bit lossy, with "a clear impact on the quality".                          | [^wwdc21-10160]               |
| RAW with a processed photo calls `didFinishProcessingPhoto` twice. Tell them apart with `isRawPhoto`. The order is not stated. | [^raw-article]                |
| The DNG has no large preview unless `rawEmbeddedThumbnailPhotoFormat` is set.                                                  | [^raw-article]                |
| For the Photos library, one WWDC21 answer prefers an embedded full-size JPEG to a RAW+JPEG pair. The article shows a pair.     | [^wwdc21-10160][^raw-article] |

## Demo figures and unconfirmed claims

- At 30 frames per second, each frame lasts 33 ms.[^wwdc23-10105]
- Demo, not a specification: about 2 photos per second with zero shutter lag and deferred processing on.[^wwdc23-10105]
- Demo, not a specification: one blocked capture became five responsive shots.[^wwdc26-304]
- **Not confirmed by these sources:** plain RAW capture is already fast because it skips most processing. It is one vendor's claim.

## Sources

[^wwdc26-304]: Apple, WWDC26 session 304, "Implement high resolution photo capture". https://developer.apple.com/videos/play/wwdc2026/304/

[^wwdc23-10105]: Apple, WWDC23 session 10105, "Create a more responsive camera experience". https://developer.apple.com/videos/play/wwdc2023/10105/

[^wwdc21-10160]: Apple, WWDC21 session 10160, "Capture and process ProRAW images". The end of the transcript was read as a summary only. https://developer.apple.com/videos/play/wwdc2021/10160/

[^wwdc21-10247]: Apple, WWDC21 session 10247. https://developer.apple.com/videos/play/wwdc2021/10247/

[^support-proraw]: Apple Support, "About Apple ProRAW", dated 2024-04-19. Older than the newest iPhones. https://support.apple.com/119916

[^raw-article]: Apple, "Capturing photos in RAW and Apple ProRAW formats". https://developer.apple.com/documentation/avfoundation/capturing-photos-in-raw-and-apple-proraw-formats

[^doc-proraw]: Apple, `isAppleProRAWEnabled`. https://developer.apple.com/documentation/avfoundation/avcapturephotooutput/isappleprorawenabled

[^doc-prepare]: Apple, `setPreparedPhotoSettingsArray(_:completionHandler:)`. https://developer.apple.com/documentation/avfoundation/avcapturephotooutput/setpreparedphotosettingsarray(_:completionhandler:)

[^doc-coordinator]: Apple, `AVCapturePhotoOutputReadinessCoordinator`. https://developer.apple.com/documentation/avfoundation/avcapturephotooutputreadinesscoordinator

[^doc-settings]: Apple, `AVCapturePhotoSettings.maxPhotoDimensions`. https://developer.apple.com/documentation/avfoundation/avcapturephotosettings/maxphotodimensions

[^doc-format]: Apple, `AVCaptureDevice.activeFormat`. https://developer.apple.com/documentation/avfoundation/avcapturedevice/activeformat

[^doc-highest]: Apple, `isHighestPhotoQualitySupported`. https://developer.apple.com/documentation/avfoundation/avcapturedevice/format/ishighestphotoqualitysupported

[^macrumors-size]: MacRumors, 2022-09-09. Read as a search excerpt only. https://www.macrumors.com/2022/09/09/iphone-14-pro-48mp-photo-size/

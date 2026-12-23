# Address and place search in the Map picker (#612)

Part of #598. Design: [ADR-0002](../adr/0002-location-services-model.md),
2026-12-23 amendment. Behind `FEATURE_FLAGS.placeSearch`, off by default.

## What shipped

- `functions/src/places/placeSearch.ts`, callable `searchPlaces`: signed-in
  callers only; relays Autocomplete (New) and a location-only Place Details
  (New) call, nothing else. Secret `PLACES_API_KEY`; `maxInstances: 3`.
- App: `draft-submission/lib/placeSearch.ts`, and in
  `screens/location-picker/` the `PlaceSearch` field, `usePlaceSearch` and
  `usePinCenter.moveTo`.
- The search shows only with the flag on, `EXPO_PUBLIC_PLACE_SEARCH_URL` set,
  on Android, after the data-collection disclosure.
- A search moves the map. Set location stays off until the user moves the pin.

## Decisions

- **Proxy, not a key in the app.** Google prefers a proxy for web service calls
  from mobile apps, and the Places SDK would need a new native dependency. The
  key is limited by API; signed-in access stands in for an app restriction,
  which a server caller cannot have.
- **Pin moved by hand.** Places coordinates may be cached for 30 days at most
  (Service Specific Terms 15.3), and a Sighting is kept longer. This is an
  engineering reading of the terms, not legal advice.
- **One session token** from the first request to the Place Details call. A
  400 ms pause and a 3-character minimum limit requests.
- **Bias** is the pin's point, only once the user or the device chose it.

## Sources

- https://developers.google.com/maps/documentation/places/web-service/place-autocomplete
- https://developers.google.com/maps/documentation/places/web-service/place-details
- https://developers.google.com/maps/documentation/places/web-service/session-pricing
- https://developers.google.com/maps/documentation/places/web-service/usage-and-billing
- https://developers.google.com/maps/documentation/places/web-service/policies
- https://developers.google.com/maps/billing-and-pricing/pricing
- https://developers.google.com/maps/api-security-best-practices
- https://cloud.google.com/maps-platform/terms (3.2.2(a), 3.2.3(b), 3.2.3(e))
- https://cloud.google.com/maps-platform/terms/maps-service-terms (15.3)

## Cost and privacy

- Free monthly caps when read: 10,000 Autocomplete Requests, then $2.83 per
  1,000; 10,000 Place Details Essentials, then $5.00 per 1,000. A session bills
  at most 12 autocomplete requests.
- No per-user limit: any signed-in account can spend quota. Set daily quotas.
- Typed text and the pin's point go to Google. The app stores and logs neither.

## Before the flag is turned on

1. Enable Places API (New) on a billed project. An EEA billing address has
   separate terms; read them first.
2. Create a key limited to Places API (New), and set daily quotas for its two
   methods and a budget alert.
3. `firebase functions:secrets:set PLACES_API_KEY`, then deploy
   `functions:searchPlaces`. A full functions deploy now needs this secret in
   every project.
4. Set `EXPO_PUBLIC_PLACE_SEARCH_URL` (GitHub variable for releases).
5. The app's terms and privacy policy must say it uses Google Maps, and link
   the Google Maps End User Additional Terms and Google Privacy Policy.
6. Set the flag to true and ship a build.

## Tests

| Test file                                            | What it verifies                            |
| ---------------------------------------------------- | ------------------------------------------- |
| `flow.placeSearch.model.test.tsx`                    | Gating, session, pin moved by hand, failure |
| `functions/src/places/__tests__/placeSearch.test.ts` | Sign-in, validation, field masks, errors    |

## Verification

Run: typecheck, lint, format, app and functions Jest. **Not run:** a real call
to Google, deploy, emulator, device. The layout over the map with the keyboard
up, and the camera move in expo-maps, **need a test drive** on Android.

## 2026-12-23 — fix (searching line, PR #614 review)

**Purpose:** Nothing showed while suggestions or a chosen place loaded.
**Change:** `PlaceSearch` shows "Searching…" in its status line while a request runs and no suggestions are listed. The same change renames the photo-removal dialog title to "Remove photo from Sighting?".

## 2026-12-23 — fix (screen reader)

**Purpose:** TalkBack can miss a live region that appears together with its message.
**Change:** the status line's live region is always mounted, and only its text changes. Not tried with TalkBack.

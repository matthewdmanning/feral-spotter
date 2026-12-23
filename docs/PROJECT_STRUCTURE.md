# Project Structure

## Directory Layout

Feature-first. Migrated 2026-11-01 (plan:
[2026-11-01-feature-folder-migration.md](planning/2026-11-01-feature-folder-migration.md)).

```
src/
├── app/           # Expo Router routes — thin re-exports of screens only
├── providers/     # AppProviders (app layer)
├── workflows/     # app-level coordination across features
│   ├── photo-entry/        # camera/library entrypoints and source selection
│   ├── account-deletion/   # deletion guard, server erasure call, device wipe
│   ├── user-data-deletion/  # Delete My Data: guard steps, server call (#537)
│   └── user-data-export/    # Download My Data: link request, opens it (ADR-0011)
├── features/
│   ├── auth/              # sign-in, Registration, auth providers, entry gate, Consent records
│   ├── permissions/       # onboarding, consent, photo, location, email opt-in
│   ├── settings/          # Settings hub + Account, Privacy and Data, Preferences pages; page layout and dialogs (components/); store, photo toggles, policies
│   ├── organizations/     # directory and core permissions; optional sharing/ (Organization Sharing screen), membership/ (Organizations tab), interactions/
│   ├── draft-submission/  # the draft (ADR-0006), create/cats/Map picker/Manage Photos screens, upload and the submitted upload queue (ADR-0013)
│   ├── camera-control/    # Camera screen and capture hooks (JS side of the Camera seam)
│   ├── library-picker/    # Library pick
│   ├── annotate/          # Box Annotation, Tutorial, inset crop bubble
│   └── history/           # Sightings tab (route `feral-reports`), Sighting detail
├── core/          # app-specific, too small to be a feature
│   ├── home/              # Home screen
│   └── location/          # Live fix (liveFix.ts) + its tuning
├── shared/        # domain-agnostic or cross-cutting kernel
│   ├── ui/{atoms,molecules,organisms}/   # Atomic Design UI kit
│   ├── analytics/         # PostHog: client lifetime + identity (posthogClient), distinct id per account epoch (analyticsId), consent-gated capture + reportError (analytics), remote flags (featureFlags)
│   ├── consent/           # consent store (disclosure, analytics, email opt-ins) + consent flow order
│   ├── hooks/  lib/       # incl. the Submission store, Tutorial status store + shared history cache
│   └── config/  types/  utils/
├── server-types/  # tsconfig.server.json includes it by path
└── test-utils/
```

Inside a feature or core unit: `screens/<route>/`, `components/`, `hooks/`
(hooks and zustand stores), `lib/`, `config/`. Only non-empty ones exist.
Tests sit in `__tests__/` beside their subject.

`functions/src/test-utils/` holds helpers shared by the functions unit and
emulator tests: the loopback guard and the fake email provider. The build
excludes it.

The mutable Submission store remains in `shared/hooks/`; draft-submission and
organizations may import it from shared, while shared modules may not import
feature modules.

## Dependency rule

Non-screen code may import its own unit or a lower level. Peers on one level
never import each other.

| Level | Unit                                     |
| ----- | ---------------------------------------- |
| 0     | `shared/`                                |
| 1     | auth                                     |
| 2     | permissions                              |
| 3     | core                                     |
| 4     | settings                                 |
| 5     | organizations                            |
| 6     | draft-submission                         |
| 7     | camera-control, library-picker, annotate |
| 8     | history                                  |
| 9     | workflows                                |

- **Screens are the composition layer.** A `screens/` file may import any unit.
  Only `src/app/` and other screens import screens.
- Routes in `src/app/` are entrypoints, not reusable modules. Providers may
  compose features and workflows, but may not import routes or screens.
  Features, workflows, shared modules and screens may not import app providers.
- **Workflows coordinate features without importing screens.** Shared app
  flows such as photo entry live here; screens invoke them. Features may not
  import workflows from non-screen code.
- No barrel (`index.ts` re-export) files: import the defining module. Metro
  bundles every re-export (#406), and barrels invite init-order cycles.
- No module-level import cycles.
- **Import style:** `@/` for everything; only a same-folder sibling stays
  relative (`./index.styles`). No `../` — such paths break on moves and evade
  the boundary check.

`eslint.config.js` enforces the level rule, the screens rule, cycles and the
`../` ban (`BOUNDARY_LEVELS`, `import/no-cycle`, `PARENT_RELATIVE`). The
architecture regression tests in `__tests__/architecture.test.ts` exercise
forbidden imports and allowed composition through the real ESLint config.
The no-barrel rule is convention only. To move code, use `node scripts/move-module.mjs
<mapping-file>`: it runs `git mv` and rewrites import and `jest.mock`
specifiers.

Where new code goes: a piece two units need moves down to the lower one, or to
`shared/` when it is domain-agnostic.

## Native modules

Expo native modules live outside `src/`, one directory per module:

```
modules/
├── native-identification-camera/   # the camera session: CameraX and AVFoundation
│   ├── src/                        # the JavaScript half
│   │   ├── types.ts                # THE CONTRACT — props, events, ref methods
│   │   └── NativeIdentificationCameraView.tsx
│   ├── android/                    # Kotlin: the Expo adapter (ExpoView, props, events)
│   │   └── core/                   # Expo-free CameraX session, shared with apps/ (ADR 0010)
│   ├── ios/                        # Swift: ExpoView + AVFoundation
│   ├── index.ts                    # public surface, re-exports types
│   └── expo-module.config.json
└── ios-camera-optimizer/           # iOS-only device tuning, used by the legacy path
```

`src/` may import from `modules/`; `modules/` never imports from `src/`. The
same one-way rule applies.

`types.ts` is the camera seam's contract and both platforms implement it. Adding
a prop, an event or a ref method there obliges Kotlin and Swift equally, so keep
it narrow: platform tuning belongs inside each platform's own files, not in the
contract. Android's tuning table is `android/core/.../CaptureTuning.kt`; the iOS
equivalents are `ios/CaptureTuning.swift` and `ios/CameraExposurePolicy.swift`.

`android/core/` must not import `expo.*` or React Native
(`scripts/check-camera-core-purity.sh`). Put Expo and React Native code in the
adapter under `android/src/`.

## Standalone apps

Fully native apps that are not part of the Expo build live under `apps/`, one
self-contained Gradle project each:

```
apps/
└── feral-camera-android/      # native camera: capture, gallery save, share sheet
    ├── core/                  # Gradle module over modules/native-identification-camera/android/core
    └── app/                   # Compose UI, MediaStore save, FileProvider share
```

An app under `apps/` may compile a module's `core/` folder. It never imports
from `src/`, and nothing in `src/` or `modules/` imports from `apps/`.

## What is verified where

Kotlin and Swift are not covered by the JavaScript checks. `npx tsc`, `npx
eslint` and `npx jest` say nothing about either. Kotlin has a local compile
(`cd android && ./gradlew :native-identification-camera:compileDebugKotlin`);
Swift has no compile check at all on the current plan, because it needs a macOS
runner. Report a Swift change as "needs test drive", never as verified.

### Organization subfeatures

`organizations/` owns the directory, permission records, validation, revocation, and generic API and Firestore permission operations. Core stores do not import membership or sharing UI.

- `sharing/{components,hooks,lib,screens}/`: consent controls, sharing workflows, shared-Sighting map/details, and authenticated photo delivery.
- `membership/{components,hooks,lib,screens}/`: invite requests, approval status, names-only roster, and leaving. Uses core permission operations without importing sharing.
- `interactions/{components,hooks}/`: comments and emoji reactions on a shared pin. Imports neither membership nor sharing; its server module receives a "may view this pin" check from the composition root.
- `functions/src/organizations/features.ts` and app routes compose the optional features. Active membership authorizes shared reads; consent still limits the returned data. Membership works with sharing disabled.

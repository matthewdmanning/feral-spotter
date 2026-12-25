# PR Test Drive

Commit: 33d53573d2ff7fbe1e45248c29c13e95b0c78d0e

## Account Settings Storage

1. Logged in using a previously signed-up account but had to accept Posthog permissions again. Permissions should be stored with other user settings in cloud (Firestore).
2. Had to do the Annotation walkthrough again.

## Annotation Walkthrough

1. Text is displayed, but there are no visuals -- only a black screen.

## Annotation

1. Increase zoom is needed.
2. Swipe gesture is too sensitive and easily to triger, especially when in landscape mode.

## Cat Observation

1. Pictures directions. Change text to "Choose this cat's profile picture."
2. Bubbled photo: no longer expands when pressed. Still is draggable and snaps to right edge.
3. Coat Pattern & Color needs a header. Place between Short / Long and Tabby / Solid / ... containers
4. Some combinations in Coat Pattern needs an extra container -- Two Color only exposes granular pattern. User can't specify the colors.
5. Owned / Domesticated needs a revamp -- requires some user feedback, especially in areas where free-roaming domesticated cats are common.
6. If the photo limit is reached, the user has no way to remove files from the Sighting. Add a "Manage Photo" Button below "Clear".
7. Use a Warning semantic color token for Clear.
8. Add Uncertain to all fields that currently don't have an Unsure, Uncertain, or Unknown option.
9. Redesign the form to use dropdowns with comfortable spacing.
10. Arrange the fields in rows. The number of fields in an individual row depends on spacing -- font size, max option string length, and screen width. Make this compatible with all orientations and with phone, tablet, and foldables.
11. Arrange the fields in rows. The number of fields in an individual row depends on spacing -- font size, max option string length, and screen width. Make this compatible with all orientations and with phone, tablet, and foldables.

## Sighting Details

1. Map does not render.
2. Catch any Location permissions denials and request permissions again if they have been removed.
3. Finished - Still has an immediately error / warning popup. The user will become frustrated since it happened immediately and there is nothing they are told to do, except "Check your connection". Get rid of this popup completely!!! Display the Sighting in the Sightings tab with its upload status. That is all that's needed.
4. After Finished is pressed, the Sighting is still active. It must be placed in the cache / buffer / backlog and the state reset. This must happen regardless of the upload disposition.
5. Pressing "Select More Photos" in Sighting Details with 10 photos leads a deadend. A popup tells the user to remove photos. the swipe back gesture leads to a warning popup. The popup when Finished is pressed should include a button Manage Photos that takes the user the "Select Photos" screen. If they select new photos, they should move to annotate then the Sighitng Details form. If no new photos are selected, they should move back to Sighting Details -- the final page's header should be change to Submit Sighting.
6. After Add A Cat, user is taken to annotation with: No way to just Cancel or full backswipe. Backswiping on the first image does nothing.

## Later Issues

1. Add the ability to enter addresses or search map locations during Set Location for the Sighting.

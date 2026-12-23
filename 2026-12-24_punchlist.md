# PR Test Drive

Commit: 33d53573d2ff7fbe1e45248c29c13e95b0c78d0e

## Tab: Sighting

1a. The Sighting is still marked "Failed" but has had weeks to upload. Check accuracy of the label, wiring, logic, and backend -- in that order -- to find the cause. Occassionally, very briefly switches to "Sending" status then back to "Failed".
1b. What are the rules for moving from "Sending" status to "Failed" status. 2. Remove the "Adult" text beside the "Cats Recorded" photo. 3. Convert the photo row into a horizontally scrollable photo strip. Contains all images from that Sighting. 4. Images maximize when pressed into a photo carousel. At the bottom: a button -- centered, half photo width -- "Make New Profile Pic". 5. Existing profile pic has yellow glow effect and always starts the photo carousel and the Cats Recorded row. 6. Address / Places resolution from coordinates -- possibly store the info if user identified to specific place instead of just a pin drop. 7. Change "Location from:" and "Picked on map" to "Location Method" and "Manual Pin Drop" -- change copy file, don't hardcode. 8. Change "Time from" and "Time of submission" to "Time Source" and "Submission Time".

## Settings

### Preferences

1. Current env flag has "Experimental" "Capture priority" available in Settings:Preferences.
   -This behavior must be blocked in Production.
   -The previous behvaior of having capture type directly on the camera screen is desired.
2. Photos:File Type row should be removed. This info should be with the camera screen selector in 1

### Privacy and Data

1. Delete My Data, Delete Account, and Download Data UI are still not visible. Is the code implemented.

## Tab: Organizations

1. Previous instructions to change copy and ui components were not implemented. Check if these appear in any commit message from this branch and children / parents besides main. Terms: "Invite", "Request membership", "Refresh membership", "organization service".

## Select Photos

1. Transition: After clicking Done, the Home screen is visible briefly before switching to the Annotation Screen.

## Annotation

1. In Landscrape mode, buttons stay in portrait mode. What are best practices for switching orientation for media plus buttons?
2. If the vertical dimension of the bounding box is at maximum size, the screen does not pinch zoom -- human confirmed by changing bounding box size and by replicating pinch zoom blocking.
3.

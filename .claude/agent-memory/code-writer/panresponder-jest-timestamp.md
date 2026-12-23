---
name: PanResponder capture in Jest needs a fresh bubble or timestamp per gesture
description: a second onMoveShouldSetResponderCapture with the same mostRecentTimeStamp returns false
---

React Native's PanResponder skips a move whose `touchHistory.mostRecentTimeStamp` it already counted, so a second capture check on the same mounted view returns `false` whatever the distance. In a test with a hand-built `touchHistory` (see `InsetCropBubble.drag.test.tsx`), render once per gesture or raise the timestamp.

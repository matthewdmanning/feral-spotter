---
name: react-hooks/refs flags a ref read inside a Gesture onEnd closure
description: give the screen a stable callback from the hook instead of a ref or useCallback in the screen; RNGH jest utils need GestureHandlerRootView and withTestId
---

`Gesture.Pan().onEnd(() => ref.current(...))` (also via a useCallback over the ref) fails lint `react-hooks/refs`. Keep the ref + effect in the hook that owns the callback and return a stable function. RNGH `fireGestureHandler(getByGestureTestId(id), [{state: State.BEGAN}, ...])` works in this jest setup if the screen is wrapped in `GestureHandlerRootView` and the gesture has `.withTestId(id)`; annotate the end state as `State` or TS infers a literal. The unistyles mock does not switch themes; use `UnistylesRuntime.getTheme()`. Python/heredoc file edits are blocked; use node -e with fs or Edit.

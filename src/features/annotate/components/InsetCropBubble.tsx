/**
 * features/annotate/components/InsetCropBubble.tsx
 *
 * Floating "docked bubble" inset crop (#174, design decided in #168 as
 * Variant B). Renders on both `annotate` (top-right) and Cat Form
 * (top-center, inside its header zone) — same component, same collapse
 * behavior, different edge. Reuses #172's box-lookup/crop-centering seam
 * unchanged; only the container shape, sizing, positioning, and collapse
 * behavior are new.
 *
 * Rounded square, not #168's circular pill (#186 regression fix) — the
 * circle read as visually heavier than intended and gave no clean way to
 * signal the Cat Form title fading beneath it the way a squared-off edge
 * does.
 *
 * Collapse is unified across both screens (2026-08-07, superseding #168's
 * per-screen edge-ward-slide-only spec): both dock toward the right screen
 * edge and shrink to a flat `COLLAPSED_DIAMETER`. `top-center` has no
 * anchoring side edge by default, so its wrap is right-anchored like
 * `top-right` and centered *while expanded* via a computed translateX,
 * animating back to the anchor on collapse — see
 * `docs/agents/ui-ux/current-state/inset-crop-bubble.md`. Defaults to collapsed on
 * mount (#202) — both screens land with a docked bubble, not one already
 * covering the frame.
 *
 * Unit note (deviation from #174's literal spec text, flagged on the
 * issue): the ticket says diameter should come from the box's
 * natural-image pixel dimensions. Fed literally into the diameter
 * formula, a modest box on a real camera photo (e.g. 25%x20% of a
 * 4032x3024 photo, ~1000x600px) computes an ~800dp bubble — unusable, and
 * inconsistent with #174's own "can compute below the 44-48dp touch
 * target" concern, which only makes sense at display scale. The #168
 * prototype's own mock inputs (40-170px against a 267px mock device
 * frame) confirm display scale was the intent. Using the device window's
 * *width* as the reference for both box axes (not width for one axis and
 * height for the other) reproduces the prototype's proportions while
 * staying isotropic — scaling each axis by a different screen dimension
 * would stretch the box's aspect ratio before it reaches a formula that's
 * sensitive to that ratio (min-side + diagonal).
 */

import { annotateCopy } from '@/src/shared/config/text'
import { usePhotoStore } from '@/src/features/draft-submission/hooks/usePhotoStore'
import { useBoundingBoxStore } from '@/src/features/draft-submission/hooks/useBoundingBoxStore'
import { computeCollapsedOffset } from '@/src/features/annotate/lib/collapse'
import { computeBubbleDiameter } from '@/src/features/annotate/lib/diameter'
import { bubbleImageRect } from '@/src/shared/lib/geometry/imageRect'
import { Image } from 'expo-image'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Animated,
  PanResponder,
  Pressable,
  useWindowDimensions,
} from 'react-native'
import { useUnistyles } from 'react-native-unistyles'
import { styles } from './InsetCropBubble.styles'

// Matches the #168 prototype's `--bubble-d` fallback — used for a
// degenerate (zero-area) box, and as the pre-report default a host layout
// (Cat Form's header zone) reserves before any bubble has confirmed a size.
export const DEFAULT_DIAMETER = 68
// Flat collapsed size (2026-08-07), not proportional to the expanded
// diameter — deliberate deviation from #168's prototype-documented
// scale(0.4) shrink-fallback. Same numeric value as DEFAULT_DIAMETER, but
// an independently tunable constant — different semantic role (a
// not-yet-confirmed-box placeholder vs. a collapsed-state target size).
export const COLLAPSED_DIAMETER = 68
/**
 * Height a host reserves for the docked bubble: the collapsed size
 * (inset-crop-bubble.md's fixed header-zone reservation).
 */
export const BUBBLE_HEADER_RESERVE = COLLAPSED_DIAMETER
const COLLAPSE_DURATION_MS = 220
// The expanded bubble is its own collapse button: never below the 48dp
// touch-target minimum (mobile-ux-layout-best-practices.md section 2), even
// for a distant cat's tiny box.
const MIN_EXPANDED_DIAMETER = 48
const BORDER_WIDTH = 1.5
// Grows the collapsed bubble's grab area by 50% (a quarter of its size per side).
const GRAB_SLOP = COLLAPSED_DIAMETER / 4
// Movement past this many dp is a drag, not a tap. A finger tap rolls a few
// dp, so this matches Android's 8dp touch slop (#606).
const DRAG_SLOP = 8
// A drop is kept this far above the window's bottom edge. The dock sits
// below the host's header and safe area, so a drop at window height minus
// one bubble would still land off-screen.
const DROP_BOTTOM_MARGIN = COLLAPSED_DIAMETER * 3

export type InsetCropEdge = 'top-center' | 'top-right'

interface InsetCropBubbleProps {
  catId: string
  edge: InsetCropEdge
  /**
   * Reports collapsed state only once the slide has actually finished, in
   * *both* directions — for a host that wants "is the bubble actually
   * covering me right now" (e.g. Cat Form's title fade: fades only once
   * expanded and positioned over it, un-fades only once collapsed and
   * docked — docs/agents/ui-ux/current-state/inset-crop-bubble.md). Reporting the
   * expand direction eagerly would fade the title before the bubble has
   * actually slid into place over it.
   */
  onSettledChange?: (collapsed: boolean) => void
  /**
   * True while a drag owns the touch: from the pan responder's grant until
   * its release or termination. A tap never sets it. A host with a scrolling
   * parent turns scrolling off while this is true, or the page scrolls under
   * a dragged bubble.
   */
  onHoldChange?: (held: boolean) => void
}

export function InsetCropBubble({
  catId,
  edge,
  onSettledChange,
  onHoldChange,
}: InsetCropBubbleProps) {
  const { theme } = useUnistyles()
  const window = useWindowDimensions()
  const getFirstBox = useBoundingBoxStore((s) => s.getFirstBox)
  // The cat's own color, so the bubble matches its box on the photo.
  const catColor = useBoundingBoxStore(
    (s) => theme.catPalette[s.catColors[catId]],
  )
  const photos = usePhotoStore((s) => s.photos)
  const [natural, setNatural] = useState({ w: 0, h: 0 })
  // Collapsed by default (#202) — both screens land with the bubble docked
  // at the edge, not already covering the photo/title.
  const [collapsed, setCollapsed] = useState(true)
  // useState (not useRef) for the stable Animated.Value — reading `.current`
  // during render trips this repo's `react-hooks/refs` lint rule.
  const [slideAnim] = useState(() => new Animated.Value(1))
  // JS-driven, on its own outer view: the collapse transform is
  // native-driven, and one transform cannot mix the two drivers.
  const [drag] = useState(() => new Animated.ValueXY())
  const [moved, setMoved] = useState(false)
  // Once moved off its dock, the bubble no longer covers the title or needs
  // the header's reserved space.
  const clearOfHost = collapsed || moved
  const box = getFirstBox(catId)
  const photo = box
    ? photos.find((p) => p.local_id === box.photo_local_id)
    : undefined

  // Both axes use one scale (the photo shown window.width wide), so the box's
  // aspect ratio survives into a formula that's sensitive to it. Box corners
  // are fractions of each side; the photo counts as square until it loads.
  const heightPerWidth = natural.w > 0 ? natural.h / natural.w : 1
  const boxWidthDp = box ? (box.upperRightX - box.lowerLeftX) * window.width : 0
  const boxHeightDp = box
    ? (box.lowerLeftY - box.upperRightY) * window.width * heightPerWidth
    : 0
  const diameter =
    boxWidthDp > 0 && boxHeightDp > 0
      ? Math.max(
          MIN_EXPANDED_DIAMETER,
          computeBubbleDiameter(boxWidthDp, boxHeightDp),
        )
      : DEFAULT_DIAMETER

  // top-center sits at the horizontal center while expanded; a dropped bubble
  // slides to the right edge so it never rests over the subheader text. The
  // drag moves only its height.
  const centeringOffset =
    edge === 'top-center'
      ? theme.layout.bubbleDockInset - (window.width - diameter) / 2
      : 0
  const snapX = collapsed ? 0 : -centeringOffset
  const maxDropY = Math.max(0, window.height - DROP_BOTTOM_MARGIN)
  const panResponder = useMemo(() => {
    const settle = () => {
      drag.flattenOffset()
      onHoldChange?.(false)
      Animated.timing(drag.x, {
        toValue: snapX,
        duration: COLLAPSE_DURATION_MS,
        useNativeDriver: false,
      }).start()
      // Keep the drop on screen: not above the dock, not past the bottom.
      drag.y.stopAnimation((y) => {
        const clamped = Math.min(Math.max(y, 0), maxDropY)
        if (clamped === y) return
        Animated.timing(drag.y, {
          toValue: clamped,
          duration: COLLAPSE_DURATION_MS,
          useNativeDriver: false,
        }).start()
      })
      setMoved(true)
    }
    return PanResponder.create({
      // Capture on the first small movement, so a drag starts at once and
      // wins over the parent ScrollView, while a tap still reaches the
      // Pressable.
      // Only the collapsed bubble drags: expanded, it is a photo to look at.
      onMoveShouldSetPanResponderCapture: (_, g) =>
        collapsed && Math.hypot(g.dx, g.dy) > DRAG_SLOP,
      onPanResponderGrant: () => {
        // A snap from an earlier drop may still be running. Its target is
        // absolute, so left running it would add to the offset taken here
        // and fling the bubble off its spot on a quick second swipe.
        drag.stopAnimation()
        drag.extractOffset()
        onHoldChange?.(true)
      },
      // Up and down only (inset-crop-bubble.md): the finger's sideways
      // movement is ignored, so the bubble never leaves its column.
      onPanResponderMove: Animated.event([null, { dy: drag.y }], {
        useNativeDriver: false,
      }),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: settle,
      // The system can take the touch mid-drag (a two-finger swipe does).
      // Settling here, not just letting go, keeps the extracted offset from
      // stranding the bubble where it was dropped.
      onPanResponderTerminate: settle,
    })
  }, [collapsed, drag, snapX, maxDropY, onHoldChange])

  // A dragged bubble keeps its height through collapse and expand, and stays
  // at the right edge: expanded it cancels the centering shift, collapsed it
  // sits in the dock column.
  const toggleCollapsed = () => {
    if (moved) {
      Animated.timing(drag.x, {
        toValue: collapsed ? -centeringOffset : 0,
        duration: COLLAPSE_DURATION_MS,
        useNativeDriver: false,
      }).start()
    }
    setCollapsed(!collapsed)
  }
  const hasSettledMounted = useRef(false)

  // Drives the visual slide/scale only — fire-and-forget, independent of
  // when (or whether) the host is told about it below. Runs even on the
  // initial mount, but from-1-to-1 is a no-op since collapsed defaults true.
  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: collapsed ? 1 : 0,
      duration: COLLAPSE_DURATION_MS,
      useNativeDriver: true,
    }).start()
  }, [collapsed, slideAnim])

  // Reports to the host (#202), delayed in both
  // directions, since a title fade needs "actually covering" rather than
  // "started moving toward." The initial mount reports immediately (no
  // animation happened, already settled).
  useEffect(() => {
    if (!hasSettledMounted.current) {
      hasSettledMounted.current = true
      onSettledChange?.(clearOfHost)
      return
    }
    const timer = setTimeout(() => {
      onSettledChange?.(clearOfHost)
    }, COLLAPSE_DURATION_MS)
    return () => clearTimeout(timer)
  }, [clearOfHost, onSettledChange])

  // No box confirmed yet for this cat (story 2) — nothing to anchor on.
  if (!box || !photo) return null

  const imageStyle = bubbleImageRect(box, natural.w, natural.h, diameter)

  // top-center's wrap is right-anchored (styles.wrapTopCenter), same as
  // top-right — so at the anchor (offset 0) it already sits flush at the
  // edge. To read as "centered" while expanded, it needs a leftward offset
  // pulling it in from that edge to the screen's horizontal center; both
  // edges then converge on the same collapsed offset, computed to land the
  // collapsed (scaled-down) bubble's visual edge back at the anchor rather
  // than short of it or past it off-screen (#202 — see
  // src/features/annotate/lib/collapse.ts).
  const collapsedOffset = computeCollapsedOffset(diameter, COLLAPSED_DIAMETER)
  const translateX = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [centeringOffset, collapsedOffset],
  })
  // The scale shrinks toward the bubble's center, so the collapsed bubble
  // would otherwise hang half the size delta below its dock, over whatever
  // sits under the header zone (which reserves only COLLAPSED_DIAMETER).
  // Lifting it by that delta docks its top edge at the zone's top.
  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -collapsedOffset],
  })
  const scale = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, COLLAPSED_DIAMETER / diameter],
  })
  const collapseTransform = [{ translateX }, { translateY }, { scale }]
  // The collapse is a scale transform, which would thin the border and
  // flatten the corners. Pre-scaling them by the inverse keeps both the same
  // on screen in either state. Same radius on both screens (inset-crop-bubble.md).
  const edgeScale = collapsed ? diameter / COLLAPSED_DIAMETER : 1
  const cornerRadius = theme.radius.md

  // The wrapper's layout box is the full unscaled bubble, far larger than a
  // collapsed bubble looks. Touches go to the inner view instead: hit-testing
  // follows its transform, so the grab area is what is drawn. Its slop is in
  // pre-scale units, so it is scaled up to GRAB_SLOP on screen.
  const grabSlop = collapsed ? (GRAB_SLOP * diameter) / COLLAPSED_DIAMETER : 0

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        edge === 'top-center' ? styles.wrapTopCenter : styles.wrapTopRight,
        { transform: drag.getTranslateTransform() },
      ]}
    >
      <Animated.View
        style={{ transform: collapseTransform }}
        hitSlop={grabSlop}
        {...panResponder.panHandlers}
      >
        <Pressable
          testID="inset-crop-bubble"
          onPress={toggleCollapsed}
          style={[
            styles.bubble,
            {
              width: diameter,
              height: diameter,
              ...(catColor ? { borderColor: catColor } : null),
              borderWidth: BORDER_WIDTH * edgeScale,
              borderRadius: cornerRadius * edgeScale,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={
            collapsed ? annotateCopy.expandCrop : annotateCopy.collapseCrop
          }
        >
          <Image
            source={{ uri: photo.uri }}
            cachePolicy="memory-disk"
            style={[styles.image, imageStyle]}
            contentFit="cover"
            onLoad={(e) =>
              setNatural({ w: e.source.width, h: e.source.height })
            }
            accessibilityLabel={annotateCopy.crop}
          />
        </Pressable>
      </Animated.View>
    </Animated.View>
  )
}

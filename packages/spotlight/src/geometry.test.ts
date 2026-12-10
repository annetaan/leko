import { expect, test } from 'vitest'

import {
  clamp,
  collapse,
  complementRects,
  cornerRect,
  cubicBezier,
  type Cutout,
  dipOpacity,
  ease,
  edgeOf,
  freeCorner,
  GLIDE_PACE,
  glideDuration,
  grow,
  chromeInsets,
  clipToSurface,
  hasArea,
  type Insets,
  heldAgainst,
  overlaps,
  holeImage,
  placement,
  lerpCutouts,
  maskLayers,
  outset,
  padCutouts,
  reach,
  type Rect,
  type Room,
  roomRect,
  sameCutouts,
  scrollDelta,
  STICKY_SLACK,
  scrollStages,
  segmentAt,
  shift,
  SIDES,
  stickySlack,
  sideWithRoom,
  type StickyInsets,
  union,
  within,
} from './geometry.js'

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height })
/** The sides an element asks for, with `auto` — which is `null` here — for the rest. */
const insets = (asked: Partial<StickyInsets>): StickyInsets => ({
  top: null,
  right: null,
  bottom: null,
  left: null,
  ...asked,
})
/** The SVG a hole layer carries, readable again. */
const svgOf = (layer: string) =>
  decodeURIComponent(layer.replace(/^url\("data:image\/svg\+xml;utf8,|"\)$/g, ''))
/** A comma-separated CSS list split at the top level, so `linear-gradient(black, black)` stays whole. */
const layersOf = (value: string) => {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < value.length; i++) {
    const c = value[i]
    if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ',' && depth === 0) {
      parts.push(value.slice(start, i).trim())
      start = i + 1
    }
  }
  parts.push(value.slice(start).trim())
  return parts
}
// Interactive by default here. Every test in this file is about geometry, and
// `maskLayers` reads the same hole whichever way this goes; the tests that are
// about it say so.
const cutout = (x: number, y: number, w: number, h: number, radius = 8): Cutout => ({
  ...rect(x, y, w, h),
  radius,
  interactive: true,
})

test('union is the bounding box, including the gap between', () => {
  expect(union([rect(10, 10, 40, 20), rect(80, 30, 20, 40)])).toEqual(rect(10, 10, 90, 60))
})

test('union of nothing is nothing', () => {
  expect(union([])).toBeNull()
})

test('grow expands on every side', () => {
  expect(grow(rect(10, 10, 40, 20), 5)).toEqual(rect(5, 5, 50, 30))
})

test('outset takes a side each, where grow takes one for all four', () => {
  expect(outset(rect(10, 10, 40, 20), { top: 1, right: 2, bottom: 3, left: 4 })).toEqual(
    rect(6, 9, 46, 24),
  )
})

// --- moving a box between two spaces
//
// `geometry.ts` says what the two spaces are and why a translation is all that
// separates them. `originOf` says how far apart they are; this is what does the
// moving, and it is what lets a draw read each box once and have it in both.

test('shift moves a rect and leaves its size alone', () => {
  expect(shift(rect(10, 20, 40, 30), { x: 5, y: -7 })).toEqual(rect(15, 13, 40, 30))
})

test("shift carries a cutout's radius and whether it is open", () => {
  // The reason it is generic. A cutout stripped to a rect on the way between
  // spaces would come out of the second one square and blocked.
  expect(shift(cutout(10, 20, 40, 30, 6), { x: 100, y: 0 })).toEqual(cutout(110, 20, 40, 30, 6))
})

test('shifting by nothing is the rect itself', () => {
  // Which is the viewport's own origin, and the whole of what a draw on a fixed
  // target pays to have its boxes in both spaces.
  expect(shift(rect(10, 20, 40, 30), { x: 0, y: 0 })).toEqual(rect(10, 20, 40, 30))
})

test('a box the port already holds asks for no scroll at all', () => {
  // The refusal a step arriving owes the viewer, and it lives here rather than
  // in a check beside the call.
  expect(scrollDelta(rect(20, 20, 40, 40), rect(0, 0, 200, 200))).toEqual({ x: 0, y: 0 })
})

test('a box past the far edge is brought to the middle, not to the edge', () => {
  // 20px over the bottom of a 200px port. The nearest edge would be 20px of
  // movement; the middle is 100px, and the middle is the point of a step.
  expect(scrollDelta(rect(20, 180, 40, 40), rect(0, 0, 200, 200))).toEqual({ x: 0, y: 100 })
})

test('a box past the near edge is brought to the middle too, from the other side', () => {
  expect(scrollDelta(rect(20, -50, 40, 40), rect(0, 0, 200, 200))).toEqual({ x: 0, y: -130 })
})

test('a port already holding one axis is moved on the other only', () => {
  expect(scrollDelta(rect(240, 40, 40, 40), rect(0, 0, 200, 200))).toEqual({ x: 160, y: 0 })
})

test('a box hanging half off the port is not "already there"', () => {
  // Visible, and not held: the hole is cut around the whole box, overhang and
  // all, so half a hole on screen is a step drawn where it cannot be read.
  expect(scrollDelta(rect(20, 180, 40, 40), rect(0, 0, 200, 200)).y).not.toBe(0)
})

test('a box more than half the port tall leads with its top edge, at the middle', () => {
  // 120 tall in a 200 port, so centring it would leave 40 above and 40 below —
  // nowhere for the message. Its top goes to the middle instead, which always
  // leaves half a port above the hole.
  expect(scrollDelta(rect(20, 300, 40, 120), rect(0, 0, 200, 200))).toEqual({ x: 0, y: 200 })
})

test('a box taller than the whole port leads with its top edge too', () => {
  // The case where centring leaves no room at all: the hole covers the port and
  // the message has nowhere on screen to be.
  expect(scrollDelta(rect(20, 300, 40, 400), rect(0, 0, 200, 200))).toEqual({ x: 0, y: 200 })
})

test('a box exactly half the port tall is still centred', () => {
  // The threshold is where being centred stops leaving a quarter of the port on
  // each side, and at the threshold it still does.
  expect(scrollDelta(rect(20, 300, 40, 100), rect(0, 0, 200, 200))).toEqual({ x: 0, y: 250 })
})

test('a tall box the port already holds is left alone all the same', () => {
  // Leading with the top edge is for a box that has to be moved. One that is
  // already showing in full is not moved, tall or not: the refusal wins.
  expect(scrollDelta(rect(20, 30, 40, 120), rect(0, 0, 200, 200))).toEqual({ x: 0, y: 0 })
})

test('leading with the near edge is vertical only', () => {
  // 120 wide in a 200 port is more than half of it, and is centred all the same —
  // DESIGN.md, **A target more than half the port tall leads with its top edge,
  // put at the middle**, is vertical only.
  expect(scrollDelta(rect(300, 20, 120, 40), rect(0, 0, 200, 200))).toEqual({ x: 260, y: 0 })
  expect(scrollDelta(rect(300, 20, 400, 40), rect(0, 0, 200, 200))).toEqual({ x: 300, y: 0 })
})

test('a scrollport of its own offset is measured in the same space as the box', () => {
  // A nested scroller's port is not at the origin. Both rects are in viewport
  // coordinates, so the delta is worked out between them and nothing else.
  expect(scrollDelta(rect(100, 100, 40, 40), rect(0, 120, 200, 200))).toEqual({ x: 0, y: -100 })
})

test('nothing here clamps, so the port is what stops at the end of the content', () => {
  // A box near the end of the content asks for a scroll past the end. That is
  // the honest delta: the scrollport clamps it and the box lands as near the
  // middle as the content allows.
  expect(scrollDelta(rect(20, 300, 40, 40), rect(0, 0, 200, 200))).toEqual({ x: 0, y: 220 })
})

// `scrollStages`: every destination of a staged scroll, worked out before any
// of them is written. DESIGN.md,
// **`scroll: 'staged'` moves one port at a time, outermost first**.

/** A port with room to spare on both axes, for a test that is not about running out. */
const roomy = (port: Rect, from = { x: 0, y: 0 }) => ({
  port,
  from,
  reach: { least: { x: 0, y: 0 }, most: { x: 2000, y: 2000 } },
})

test('one port is asked for its own destination, clamped to its own end', () => {
  // The delta is 220 and the port has 150 left, so 150 is the answer: the port
  // would clamp it anyway, and the arithmetic for the port outside it has to
  // know which of the two happened.
  expect(
    scrollStages(rect(20, 300, 40, 40), [
      {
        port: rect(0, 0, 200, 200),
        from: { x: 0, y: 0 },
        reach: { least: { x: 0, y: 0 }, most: { x: 0, y: 150 } },
      },
    ]),
  ).toEqual([{ x: 0, y: 150 }])
})

test('an outer port is measured against the box the inner one moved', () => {
  // The row is 400 down the screen and the panel brings it to 130 by scrolling
  // 270. Measured where it started, the page would move 320 to centre it; the
  // page it is now on already holds it, so the page does not move at all.
  expect(
    scrollStages(rect(20, 400, 40, 40), [
      roomy(rect(0, 100, 100, 100)),
      roomy(rect(0, 0, 200, 200)),
    ]),
  ).toEqual([
    { x: 0, y: 270 },
    { x: 0, y: 0 },
  ])
})

test('a clamped inner port moves the outer one by what happened, not what was asked', () => {
  // The panel is asked for 270 and has 100 left. The page is then measured
  // against a box that came up 100, not 270 — 220 rather than nothing.
  expect(
    scrollStages(rect(20, 400, 40, 40), [
      {
        port: rect(0, 100, 100, 100),
        from: { x: 0, y: 0 },
        reach: { least: { x: 0, y: 0 }, most: { x: 0, y: 100 } },
      },
      roomy(rect(0, 0, 200, 200)),
    ]),
  ).toEqual([
    { x: 0, y: 100 },
    { x: 0, y: 220 },
  ])
})

test('a port that already holds the box stays where it is and moves nothing along', () => {
  // Both answers are where the ports already stand — the refusal `scrollDelta`
  // makes, carried through the fold rather than special-cased here.
  expect(
    scrollStages(rect(20, 120, 40, 40), [
      roomy(rect(0, 100, 100, 100), { x: 0, y: 50 }),
      roomy(rect(0, 0, 200, 200), { x: 0, y: 30 }),
    ]),
  ).toEqual([
    { x: 0, y: 50 },
    { x: 0, y: 30 },
  ])
})

test('three ports compose, each measured against every move inside it', () => {
  // A row 1500 down the page, in a list clipped by the panel that holds it. The
  // list comes up 420 and the panel 250, so the page is measured against a row
  // 670 higher than the one it was handed: 550 rather than 1220.
  expect(
    scrollStages(rect(20, 1500, 200, 40), [
      roomy(rect(0, 900, 300, 400)),
      roomy(rect(0, 700, 300, 300)),
      {
        port: rect(0, 0, 400, 600),
        from: { x: 0, y: 0 },
        reach: { least: { x: 0, y: 0 }, most: { x: 0, y: 3000 } },
      },
    ]),
  ).toEqual([
    { x: 0, y: 420 },
    { x: 0, y: 250 },
    { x: 0, y: 550 },
  ])
})

// `reach` and `within`: the offsets a port can stand at, which run below zero
// across on a right-to-left port — DESIGN.md, **A right-to-left surface
// scrolls from its right edge, and its layers are pinned there**.

test('a left-to-right port reaches from zero to its limit', () => {
  const range = reach({ width: 3000, height: 2000 }, { width: 800, height: 600 }, false)
  expect(range).toEqual({ least: { x: 0, y: 0 }, most: { x: 2200, y: 1400 } })
  expect(within({ x: -50, y: 1500 }, range)).toEqual({ x: 0, y: 1400 })
})

test('a right-to-left port reaches from minus its limit to zero', () => {
  // Across only: down is never reversed.
  const range = reach({ width: 3000, height: 2000 }, { width: 800, height: 600 }, true)
  expect(range).toEqual({ least: { x: -2200, y: 0 }, most: { x: 0, y: 1400 } })
  expect(within({ x: -2500, y: -10 }, range)).toEqual({ x: -2200, y: 0 })
  expect(within({ x: 40, y: 700 }, range)).toEqual({ x: 0, y: 700 })
  expect(within({ x: -1000, y: 700 }, range)).toEqual({ x: -1000, y: 700 })
})

test('a port with nothing to scroll reaches nowhere, in either direction', () => {
  for (const rightToLeft of [false, true]) {
    const range = reach({ width: 700, height: 500 }, { width: 800, height: 600 }, rightToLeft)
    expect(range.most.x - range.least.x).toBe(0)
    expect(range.most.y - range.least.y).toBe(0)
    expect(within({ x: -300, y: 300 }, range).x).toBeCloseTo(0, 9)
  }
})

test('a staged scroll holds a right-to-left port within its own reach', () => {
  // The panel is right to left and stands at -100. The box is 300 left of its
  // port and asks for a move of -380, which the panel has 300 left of: it goes
  // to its far end at -400, and the page is measured against a box that came
  // 300 right rather than 380.
  expect(
    scrollStages(rect(-200, 50, 40, 40), [
      {
        port: rect(100, 0, 200, 200),
        from: { x: -100, y: 0 },
        reach: { least: { x: -400, y: 0 }, most: { x: 0, y: 0 } },
      },
      {
        port: rect(0, 0, 800, 600),
        from: { x: -1000, y: 0 },
        reach: { least: { x: -2200, y: 0 }, most: { x: 0, y: 1400 } },
      },
    ]),
  ).toEqual([
    { x: -400, y: 0 },
    { x: -1000, y: 0 },
  ])
})

test('a glide takes longer the further it goes, by the cube root of the way', () => {
  // A person is meant to take in the page while it moves, so the way counts;
  // but eight times the distance is twice the glide, not eight times it.
  expect(glideDuration(1000, 320)).toBe(10 * GLIDE_PACE)
  expect(glideDuration(8000, 320)).toBe(20 * GLIDE_PACE)
})

test('a short glide still runs for as long as the morph', () => {
  // The morph's length is the floor, so a small move glides rather than snaps,
  // and a host that asked for a slower morph gets a glide no quicker than it.
  // At the default morph the root is over the floor within a few pixels, so
  // the floor is mostly the slow host's.
  expect(glideDuration(8, 320)).toBe(320)
  expect(glideDuration(1000, 5000)).toBe(5000)
})

test('collapse keeps the centre', () => {
  expect(collapse(rect(10, 20, 40, 20))).toEqual(rect(30, 30, 0, 0))
})

test('a radius never exceeds half the shorter side', () => {
  // Asking for a radius bigger than the box would otherwise produce an image
  // the browser draws differently from the halo laid over the same hole.
  expect(svgOf(holeImage(cutout(0, 0, 20, 10, 999)))).toContain('rx="5"')
})

test('a hole is drawn at its own size and laid where it belongs', () => {
  // Not an image the size of the surface with the hole painted into it —
  // DESIGN.md, **Drawing**, for what that would cost an engine on a scrim
  // thousands of pixels tall.
  const { image, position } = maskLayers(2000, 12000, [cutout(300, 9000, 120, 60)])
  const [surface, hole] = layersOf(image)
  expect(surface).toBe('linear-gradient(black, black)')
  expect(svgOf(hole!)).toContain('width="120" height="60"')
  expect(position).toBe('0 0, 300px 9000px')
})

test('the holes union rather than alternate', () => {
  // The whole reason the scrim is masked and not clipped — DESIGN.md,
  // **Drawing**. `add` between the hole layers makes two overlapping holes one
  // hole.
  const { composite } = maskLayers(800, 600, [cutout(0, 0, 100, 100), cutout(50, 50, 100, 100)])
  expect(composite).toBe('subtract, add, add')
})

test('a cutout with no area contributes no layer', () => {
  // `geometry.ts` says why a morph's collapsed leftover is dropped rather than
  // drawn at no size.
  const { image, position, composite } = maskLayers(800, 600, [
    cutout(10, 10, 100, 40),
    { ...rect(200, 200, 0, 0), radius: 0, interactive: false },
  ])
  expect(layersOf(image)).toHaveLength(2)
  expect(position).toBe('0 0, 10px 10px')
  expect(composite).toBe('subtract, add')
})

test('a cutout hanging off the surface is trimmed to it', () => {
  // Only a bound on what is drawn: the part taken off is off the scrim, where
  // nothing is painted either way. It is what keeps the opening's holes — each
  // one larger than the whole surface — from being drawn at that size.
  expect(clipToSurface(800, 600, cutout(-2000, -2000, 5000, 5000))).toMatchObject(
    rect(0, 0, 800, 600),
  )
})

test('a trimmed hole keeps its shape: the rect rides whole at a negative offset', () => {
  // A target flush with the top of the page, grown by its padding, hangs off
  // the surface. The image is clipped to what is on the surface, but the hole
  // inside it is not reshaped: rounding a corner at the clip line would paint
  // dark wedges over the target's own corners, where the true hole runs
  // straight across — and would part company with the halo, which is laid
  // from the same unclipped cutout.
  const { image, position } = maskLayers(1000, 800, [cutout(100, -8, 200, 50)])
  const hole = svgOf(layersOf(image)[1]!)
  expect(hole).toContain('width="200" height="42">')
  expect(hole).toContain('<rect x="0" y="-8" width="200" height="50" rx="8"')
  expect(position).toBe('0 0, 100px 0px')
})

test('no hole image is ever larger than the surface', () => {
  const m = 1710
  const { image } = maskLayers(1710, 952, [cutout(-m, -m, 1710 + m * 2, 952 + m * 2, 0)])
  expect(svgOf(layersOf(image)[1]!)).toContain('width="1710" height="952"')
})

test('a hole at full opacity is drawn exactly as it always was', () => {
  const c = cutout(10, 10, 100, 40)
  expect(holeImage(c, c, 1)).toBe(holeImage(c))
  expect(svgOf(holeImage(c))).not.toContain('fill-opacity')
  expect(maskLayers(800, 600, [c], 1)).toEqual(maskLayers(800, 600, [c]))
})

test('a hole drawn below full opacity carries it, on every hole of the mask', () => {
  // DESIGN.md, **A failed attempt**: a refusal under reduced motion dims the
  // holes, and the surface it is cut from stays whole.
  const both = [cutout(10, 10, 100, 40), cutout(200, 10, 100, 40)]
  const [surface, ...dimmed] = layersOf(maskLayers(800, 600, both, 0.5).image)
  expect(surface).toBe('linear-gradient(black, black)')
  expect(dimmed).toHaveLength(2)
  for (const layer of dimmed) expect(svgOf(layer)).toContain('fill="black" fill-opacity="0.5"')

  // Closed is still a layer, written as closed, and not a hole taken away.
  const closed = layersOf(maskLayers(800, 600, both, 0).image)
  expect(closed).toHaveLength(3)
  for (const layer of closed.slice(1)) expect(svgOf(layer)).toContain('fill-opacity="0"')
})

test('a dip leaves the hole open at both ends and closed halfway', () => {
  expect(dipOpacity(0)).toBe(1)
  expect(dipOpacity(1)).toBe(1)
  expect(dipOpacity(0.5)).toBeCloseTo(0)
})

test('hasArea tells a hole from a leftover', () => {
  expect(hasArea(rect(0, 0, 10, 10))).toBe(true)
  expect(hasArea(rect(5, 5, 0, 10))).toBe(false)
})

test('overlaps is symmetric and answers no for two rects apart', () => {
  const viewport = rect(0, 0, 100, 100)
  const away = rect(200, 200, 40, 40)
  expect(overlaps(viewport, away)).toBe(false)
  expect(overlaps(away, viewport)).toBe(false)
})

test('overlaps says yes for a corner, a containment and either way round', () => {
  const viewport = rect(0, 0, 100, 100)
  for (const other of [rect(90, 90, 40, 40), rect(10, 10, 20, 20), rect(-50, -50, 400, 400)]) {
    expect(overlaps(viewport, other)).toBe(true)
    expect(overlaps(other, viewport)).toBe(true)
  }
})

test('overlaps says no for two rects that only touch along an edge', () => {
  // The same line hasArea draws: a match resting exactly on the fold has none
  // of itself on screen.
  const viewport = rect(0, 0, 100, 100)
  expect(overlaps(viewport, rect(100, 0, 40, 40))).toBe(false)
  expect(overlaps(viewport, rect(0, 100, 40, 40))).toBe(false)
  expect(overlaps(viewport, rect(-40, 0, 40, 100))).toBe(false)
})

test('overlaps keeps a rect of no size that is inside all the same', () => {
  // A rendered element of no size has a place on the page — `target.ts`'s
  // `hasBox` is the same rule — so one inside the viewport is inside it. On the
  // edge it is the case above, and is not.
  expect(overlaps(rect(0, 0, 100, 100), rect(50, 50, 0, 0))).toBe(true)
  expect(overlaps(rect(0, 0, 100, 100), rect(100, 50, 0, 0))).toBe(false)
})

test('lerpCutouts blends the geometry and takes the flag from the destination', () => {
  const from = [{ ...rect(0, 0, 100, 100), radius: 0, interactive: true }]
  const to = [{ ...rect(100, 200, 200, 300), radius: 16, interactive: false }]

  expect(lerpCutouts(from, to, 0)).toEqual([
    { ...rect(0, 0, 100, 100), radius: 0, interactive: false },
  ])
  expect(lerpCutouts(from, to, 0.5)).toEqual([
    { ...rect(50, 100, 150, 200), radius: 8, interactive: false },
  ])
  expect(lerpCutouts(from, to, 1)).toEqual(to)
})

test('cutout lists are padded to equal length so every hole has a counterpart', () => {
  const [from, to] = padCutouts(
    [cutout(0, 0, 50, 50), cutout(200, 0, 50, 50)],
    [cutout(0, 0, 80, 80)],
  )
  expect(from).toHaveLength(2)
  expect(to).toHaveLength(2)

  // The surplus cutout does not vanish — it shrinks to nothing at its own
  // centre, which reads as leaving rather than blinking out.
  expect(to[1]).toEqual({ x: 225, y: 25, width: 0, height: 0, radius: 0, interactive: false })
})

// A negative progress used to index one before the first path, hand `undefined`
// to the interpolation, and throw inside the animation loop — which killed the
// loop silently and left the scrim on whatever it had, looking like a step that
// simply never happened.
test('a progress value from a clock never falls outside the series', () => {
  for (const progress of [-1, -0.2, -0.000001, 0, 0.5, 0.999999, 1, 1.5]) {
    const { index, local } = segmentAt(3, progress)
    expect(index).toBeGreaterThanOrEqual(0)
    expect(index).toBeLessThanOrEqual(1)
    expect(local).toBeGreaterThanOrEqual(0)
    expect(local).toBeLessThanOrEqual(1)
  }
})

test('a two-path morph always sits on its only span', () => {
  expect(segmentAt(2, -5)).toEqual({ index: 0, local: 0 })
  expect(segmentAt(2, 0.25)).toEqual({ index: 0, local: 0.25 })
  expect(segmentAt(2, 1)).toEqual({ index: 0, local: 1 })
})

// --- the curve, and the range a scroll is held in

test('the ease starts at nothing and ends at everything', () => {
  expect(ease(0)).toBe(0)
  expect(ease(1)).toBe(1)
})

test('the ease is out: half the time has covered most of the way', () => {
  expect(ease(0.5)).toBeCloseTo(0.878, 3)
})

test('the ease leaves from rest, where the ease-out shoved', () => {
  // annetaan/leko-archive#154. The curve before this one was
  // `1 - (1 - t) ** 3`, which is at full speed on its first frame and answers
  // 0.0297 here — three per cent of the way in one per cent of the time, and on
  // a glide that is the whole viewport jumping. DESIGN.md, **The morph**.
  expect(ease(0.01)).toBeLessThan(0.01)
})

test('half the way is covered in the first fifth of the time', () => {
  // The other half of the shape, which DESIGN.md, **The morph**, argues:
  // nothing was traded away for the soft start.
  expect(ease(0.2)).toBeCloseTo(0.5, 2)
})

test('cubicBezier(0, 0, 1, 1) is the line', () => {
  const linear = cubicBezier(0, 0, 1, 1)
  for (const t of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) expect(linear(t)).toBeCloseTo(t, 6)
})

test('cubicBezier solves x for t rather than reading t as x', () => {
  // What the parameter search is for: the control points are not the curve's
  // own parameter. Evaluating the vertical Bézier at `t` directly answers
  // 0.104 here, which is a different curve that also runs from 0 to 1.
  expect(cubicBezier(0.2, 0, 0, 1)(0.2)).toBeCloseTo(0.5, 2)
})

test('a control point outside the range still runs from 0 to 1', () => {
  // The horizontal control points are held inside the range, because outside
  // it the search has no single answer to find. A host that writes one anyway
  // gets a curve rather than a hole in the animation.
  //
  // `x1` past `x2` rather than either one merely out of range: unclamped, this
  // pair turns back on 28 of the samples below, where `(-2, 0, 3, 1)` is
  // monotonic by luck and holds nothing.
  const wild = cubicBezier(2, 0, -1, 1)
  expect(wild(0)).toBe(0)
  expect(wild(1)).toBe(1)
  let last = 0
  for (let t = 0; t <= 1.0000001; t += 0.01) {
    const now = wild(t)
    expect(Number.isFinite(now)).toBe(true)
    expect(now).toBeGreaterThanOrEqual(last - 1e-9)
    last = now
  }
})

test('the ease never turns back', () => {
  let last = ease(0)
  for (let t = 0; t <= 1.0000001; t += 0.01) {
    const now = ease(t)
    expect(now).toBeGreaterThanOrEqual(last)
    last = now
  }
})

test('a cutout arrives rather than stops', () => {
  // What the curve is for: the last tenth of the time covers far less ground
  // than the first, so a hole slows into place instead of halting on arrival.
  const first = ease(0.1) - ease(0)
  const final = ease(1) - ease(0.9)
  expect(final).toBeLessThan(first)
})

test('clamp holds a value inside the range', () => {
  expect(clamp(40, 100)).toBe(40)
})

test('a value past the end is the end, and one before the start is the start', () => {
  expect(clamp(140, 100)).toBe(100)
  expect(clamp(-40, 100)).toBe(0)
})

test('a range with no room at all clamps to zero', () => {
  // A page shorter than its viewport has a negative scroll range, and the only
  // offset it can reach is `0`. A clamp that took the negative end for a
  // maximum would answer with it.
  expect(clamp(40, -100)).toBe(0)
  expect(clamp(-40, -100)).toBe(0)
})

const area = (rects: Rect[]): number =>
  rects.reduce((sum, block) => sum + block.width * block.height, 0)

// What the scrim blocks with. The property that matters is not the shape of the
// answer but that no rectangle ever lands on a hole: that is what keeps a
// scrollable target scrolling, and what makes constraint 1 true by construction
// rather than by trusting a clip.
test('the blocking rectangles never touch a hole, however the holes are placed', () => {
  const surfaces: Rect[][] = [
    [],
    [{ x: 100, y: 100, width: 200, height: 80 }],
    // Two holes side by side, then stacked, then overlapping, then crossing the
    // edges of the surface — the last is the opening frame, which is a hole
    // larger than everything.
    [
      { x: 40, y: 40, width: 100, height: 60 },
      { x: 300, y: 40, width: 100, height: 60 },
    ],
    [
      { x: 40, y: 40, width: 100, height: 60 },
      { x: 40, y: 300, width: 100, height: 60 },
    ],
    [
      { x: 40, y: 40, width: 200, height: 200 },
      { x: 150, y: 150, width: 200, height: 200 },
    ],
    [{ x: -500, y: -500, width: 2000, height: 2000 }],
  ]

  for (const holes of surfaces) {
    const rects = complementRects(600, 500, holes)
    for (const block of rects) {
      for (const hole of holes) {
        expect(overlaps(block, hole)).toBe(false)
      }
      expect(block.width).toBeGreaterThan(0)
      expect(block.height).toBeGreaterThan(0)
    }
  }
})

test('the blocking rectangles cover everything the holes do not', () => {
  const holes = [
    { x: 100, y: 100, width: 200, height: 80 },
    { x: 400, y: 300, width: 100, height: 100 },
  ]
  const covered = area(complementRects(600, 500, holes))
  // The holes are disjoint here, so what is left is the surface minus both.
  expect(covered).toBe(600 * 500 - (200 * 80 + 100 * 100))
})

test('a hole larger than the surface leaves nothing to block with', () => {
  expect(complementRects(600, 500, [{ x: -100, y: -100, width: 900, height: 800 }])).toEqual([])
})

// `freeCorner` is what keeps the close control off a hole. A control on top of
// a cutout takes back the interaction the cutout exists to allow, which is the
// first constraint, so this has to answer with a corner that is clear whenever
// one is.

const SIZE = { width: 120, height: 40 }
const band = (y: number): Rect => ({ x: 0, y, width: 1000, height: 80 })

test('the top right corner is taken when nothing is in the way', () => {
  expect(freeCorner(1000, 800, SIZE, [], 16)).toBe('top-right')
})

test('a hole under the preferred corner sends the box to the next one', () => {
  // An account menu, which is exactly what sits in that corner on a real page.
  const menu = { x: 840, y: 8, width: 150, height: 48 }

  expect(freeCorner(1000, 800, SIZE, [menu], 16)).toBe('top-left')
})

test('the order is top right, top left, bottom right, bottom left', () => {
  expect(freeCorner(1000, 800, SIZE, [band(0)], 16)).toBe('bottom-right')
  expect(
    freeCorner(1000, 800, SIZE, [band(0), { x: 500, y: 720, width: 500, height: 80 }], 16),
  ).toBe('bottom-left')
})

test('a corner is only taken when the box clears the hole, not the corner point', () => {
  // The hole misses the very corner and still covers where the box would go.
  const near = { x: 900, y: 40, width: 60, height: 30 }

  expect(freeCorner(1000, 800, SIZE, [near], 16)).toBe('top-left')
})

test('every corner covered gives the least covered one, and gives it every time', () => {
  // No corner is left clear here, and something still has to be pressable.
  const holes = [
    { x: 0, y: 0, width: 1000, height: 60 },
    { x: 0, y: 700, width: 1000, height: 100 },
  ]

  // The header is shallower than the footer, so the top corners are covered
  // less. Ties go to the earlier corner, which makes the answer repeatable.
  expect(freeCorner(1000, 800, SIZE, holes, 16)).toBe('top-right')
  expect(freeCorner(1000, 800, SIZE, holes, 16)).toBe('top-right')
})

// What a host says about its own chrome, and what every reader takes from it.
// The boxes are read per draw and folded into bands here, so nothing is written
// twice and nothing is kept — DESIGN.md, **A host's own chrome is named once,
// and every reader takes the boxes**.

/** The sandbox's own footer, at the viewport annetaan/leko-archive#141 measured. */
const FOOTER: Rect = { x: 0, y: 621, width: 1280, height: 179 }

test('a chrome box against an edge is a band as deep as it reaches', () => {
  expect(chromeInsets(1280, 800, [FOOTER])).toEqual({ top: 0, right: 0, bottom: 179, left: 0 })
})

test('the deepest band on a side is the one that counts', () => {
  const strip = { x: 0, y: 700, width: 400, height: 100 }

  expect(chromeInsets(1280, 800, [FOOTER, strip])).toEqual({
    top: 0,
    right: 0,
    bottom: 179,
    left: 0,
  })
})

test('a box between two opposite edges claims neither', () => {
  // As near the top as the foot, so neither is the edge it belongs to. Claiming
  // both would put a band from each end and leave a room of no height, and the
  // message would then be docked onto the very widget the bands were for.
  const floating = { x: 500, y: 350, width: 280, height: 100 }

  expect(chromeInsets(1280, 800, [floating])).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
})

test('a box centred on one axis is placed by the other', () => {
  const rail = { x: 0, y: 350, width: 280, height: 100 }

  expect(chromeInsets(1280, 800, [rail])).toEqual({ top: 0, right: 0, bottom: 0, left: 280 })
})

test('a box in a corner claims both edges it is nearest', () => {
  // A support bubble, 60 square, 20 in from the bottom right corner: 80 deep
  // from each of the two, and further from the other two than that.
  const bubble = { x: 1200, y: 720, width: 60, height: 60 }

  expect(chromeInsets(1280, 800, [bubble])).toEqual({ top: 0, right: 80, bottom: 80, left: 0 })
})

test('chrome with no part of it on screen claims nothing', () => {
  const gone = { x: -400, y: 300, width: 200, height: 100 }

  expect(chromeInsets(1280, 800, [gone])).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
})

test('the room is the viewport with the bands taken off', () => {
  const viewport = rect(0, 0, 1280, 800)
  const chrome = chromeInsets(1280, 800, [FOOTER])

  expect(roomRect({ viewport, chrome })).toEqual(rect(0, 0, 1280, 621))
})

// The side the message takes. annetaan/leko-archive#141's table is the case: a
// hole in the middle of the screen with 200px under it, and a footer that owns
// 179 of them.

const room = { viewport: rect(0, 0, 1280, 800), chrome: chromeInsets(1280, 800, [FOOTER]) }

/** A room the host's chrome claims none of. */
const bare = (viewport: Rect): Room => ({
  viewport,
  chrome: { top: 0, right: 0, bottom: 0, left: 0 },
})

test('a side is chosen from the room, not the viewport', () => {
  // A row centred on screen, and the box that goes beside it: 435..629 when it
  // goes below, which is into the footer at 621.
  const row = rect(560, 381, 160, 38)
  const note = { width: 320, height: 194 }

  expect(sideWithRoom(row, note, bare(rect(0, 0, 1280, 800)), 16)).toEqual({
    side: 'bottom',
    margin: 16,
    fits: true,
  })
  expect(sideWithRoom(row, note, room, 16)).toEqual({ side: 'top', margin: 16, fits: true })
})

test('a taller message beside a lower row goes the same way', () => {
  // annetaan/leko-archive#141's second row: the message would be 525..761,
  // further into the footer.
  const row = rect(560, 471, 160, 38)
  const note = { width: 320, height: 236 }

  expect(sideWithRoom(row, note, room, 16)).toEqual({ side: 'top', margin: 16, fits: true })
})

test('no side has room, and bottom comes back marked as not fitting', () => {
  // What that means is `placement`'s to decide — DESIGN.md, **The message**.
  const wide = rect(0, 0, 1280, 621)

  expect(sideWithRoom(wide, { width: 320, height: 194 }, room, 16)).toEqual({
    side: 'bottom',
    margin: 16,
    fits: false,
  })
})

test('sideWithRoom tries the sides in the order it is given', () => {
  // 381px above the row and 381px below it, so either fits.
  const row = rect(560, 381, 160, 38)
  const note = { width: 320, height: 194 }
  const viewport = bare(rect(0, 0, 1280, 800))

  expect(sideWithRoom(row, note, viewport, 16, ['top', ...SIDES])).toEqual({
    side: 'top',
    margin: 16,
    fits: true,
  })
  expect(sideWithRoom(row, note, viewport, 16)).toEqual({ side: 'bottom', margin: 16, fits: true })
})

test('sideWithRoom falls back to the first side it is given', () => {
  const wide = rect(0, 0, 1280, 621)

  expect(sideWithRoom(wide, { width: 320, height: 194 }, room, 16, ['left', ...SIDES])).toEqual({
    side: 'left',
    margin: 16,
    fits: false,
  })
})

/** A phone's viewport, 375 wide and `height` tall, under the host's chrome. */
const phone = (height: number, chrome: Partial<Insets>): Room => ({
  viewport: rect(0, 0, 375, height),
  chrome: { top: 0, right: 0, bottom: 0, left: 0, ...chrome },
})

test('with no chrome, the margin is the gap on every side', () => {
  const note = { width: 343, height: 88 }
  const viewport = bare(rect(0, 0, 375, 667))
  // Inside the viewport, straddling its foot, and wholly past it.
  for (const hole of [rect(16, 300, 343, 50), rect(16, 640, 343, 50), rect(16, 900, 343, 50)]) {
    for (const side of SIDES) {
      expect(sideWithRoom(hole, note, viewport, 8, [side]).margin).toBe(8)
    }
  }
})

test('a hole under the footer holds its message clear of the footer', () => {
  // #55: the room ends at 583, and laid 8px off the hole's top the box would be
  // 533..621, in the footer. Laid 8px off the room's edge it is 487..575.
  const hole = rect(0, 629, 375, 53)
  const note = { width: 343, height: 88 }

  expect(sideWithRoom(hole, note, phone(667, { bottom: 84 }), 8)).toEqual({
    side: 'top',
    margin: 54,
    fits: true,
  })
})

test('a hole under a top bar holds its message below the bar', () => {
  const hole = rect(0, -20, 375, 50)
  const note = { width: 343, height: 88 }

  expect(sideWithRoom(hole, note, phone(667, { top: 60 }), 8)).toEqual({
    side: 'bottom',
    margin: 38,
    fits: true,
  })
})

test('the margin grows from the gap as the hole goes under the footer', () => {
  // No step where the push starts: the hole's top on the room's edge is held
  // the gap off, and a pixel under it a pixel further.
  const note = { width: 343, height: 88 }
  const footed = phone(667, { bottom: 84 })

  expect(sideWithRoom(rect(0, 583, 375, 40), note, footed, 8)).toEqual({
    side: 'top',
    margin: 8,
    fits: true,
  })
  expect(sideWithRoom(rect(0, 584, 375, 40), note, footed, 8)).toEqual({
    side: 'top',
    margin: 9,
    fits: true,
  })
})

test('a hole under a left rail holds its message right of the rail', () => {
  const hole = rect(-20, 300, 50, 40)
  const note = { width: 200, height: 88 }

  expect(sideWithRoom(hole, note, phone(667, { left: 60 }), 8, ['right'])).toEqual({
    side: 'right',
    margin: 38,
    fits: true,
  })
})

test('a hole under a right rail holds its message left of the rail', () => {
  // The room ends at 335, so the box ends 8px short of it.
  const hole = rect(345, 300, 50, 40)
  const note = { width: 200, height: 88 }

  expect(sideWithRoom(hole, note, phone(667, { right: 40 }), 8, ['left'])).toEqual({
    side: 'left',
    margin: 18,
    fits: true,
  })
})

test('a hole past the fold keeps its message beside it', () => {
  // Laid 8px off, the box is 668..756: past the viewport, so over no chrome.
  const hole = rect(0, 764, 375, 50)
  const note = { width: 343, height: 88 }

  expect(sideWithRoom(hole, note, phone(667, { bottom: 84 }), 8)).toEqual({
    side: 'top',
    margin: 8,
    fits: true,
  })
})

test('a message straddling the fold under the footer is still held clear of it', () => {
  const hole = rect(0, 700, 375, 50)
  const note = { width: 343, height: 88 }

  expect(sideWithRoom(hole, note, phone(667, { bottom: 84 }), 8)).toEqual({
    side: 'top',
    margin: 125,
    fits: true,
  })
})

test('a side whose message would reach into the chrome has no room', () => {
  // 242px above the hole, enough for the note 8px off it; held clear of the
  // footer instead, it would run 32px off the top.
  const hole = rect(0, 250, 375, 40)
  const note = { width: 343, height: 240 }

  expect(sideWithRoom(hole, note, phone(300, { bottom: 84 }), 8)).toEqual({
    side: 'bottom',
    margin: 8,
    fits: false,
  })
})

test('the fallback side carries its own margin', () => {
  const hole = rect(0, 250, 375, 40)
  const note = { width: 343, height: 240 }

  expect(sideWithRoom(hole, note, phone(300, { bottom: 84 }), 8, ['top', ...SIDES])).toEqual({
    side: 'top',
    margin: 42,
    fits: false,
  })
})

// Where the message goes when no side has room. #108 is the case: a 390x844
// phone with a 56px bar across the top, and a map filling the rest of it.

const mapped: Room = {
  viewport: rect(0, 0, 390, 844),
  chrome: { top: 56, right: 0, bottom: 0, left: 0 },
}
const map = rect(0, 56, 390, 788)
const card = { width: 358, height: 120 }

test('a shown hole with no side that has room docks the message', () => {
  expect(placement(sideWithRoom(map, card, mapped, 8), false)).toBe('dock')
})

test('an open hole with no side that has room keeps the first side', () => {
  expect(placement(sideWithRoom(map, card, mapped, 8), true)).toEqual({ side: 'bottom', margin: 8 })
})

test('a side that fits is kept whether the hole is open or not', () => {
  // The search field in the bar, with the map below it to hold the message.
  const search = rect(16, 8, 358, 40)
  const fitted = sideWithRoom(search, card, mapped, 8)
  expect(fitted.fits).toBe(true)

  const beside = { side: fitted.side, margin: fitted.margin }
  expect(placement(fitted, false)).toEqual(beside)
  expect(placement(fitted, true)).toEqual(beside)
})

test('a corner rect sits inside the viewport, gap in from both edges', () => {
  expect(cornerRect(1000, 800, SIZE, 'top-right', 16)).toEqual({
    x: 1000 - 120 - 16,
    y: 16,
    width: 120,
    height: 40,
  })
  expect(cornerRect(1000, 800, SIZE, 'bottom-left', 16)).toEqual({
    x: 16,
    y: 800 - 40 - 16,
    width: 120,
    height: 40,
  })
})

// --- what a sticky box's inset says about it
//
// The arithmetic behind which of a sticky target's two states it is in —
// DESIGN.md, **Pinned is read from the inset, never from `offsetTop`**, and
// `spike/a-sticky-target-pinning/` is the page that scored it against the two
// tests it beat. The port here is the scrollport, in the same coordinates as
// the box, which is what the caller reads.

test('a sticky box sitting on its inset is held', () => {
  const port = rect(0, 0, 400, 300)
  expect(stickySlack(rect(20, 0, 200, 40), port, insets({ top: 0 })).y).toBe(0)
  expect(heldAgainst(rect(20, 0, 200, 40), port, insets({ top: 0 }))).toBe(true)
  // And with an inset of its own, which is what a bar under another bar has.
  expect(stickySlack(rect(20, 56, 200, 40), port, insets({ top: 56 })).y).toBe(0)
})

test('a sticky box short of its inset is riding, by the scroll left to the pin', () => {
  // 130px of scroll before the box reaches `top: 20`, which is what the spike
  // showed the same number predicting to the pixel.
  const slack = stickySlack(rect(20, 150, 200, 40), rect(0, 0, 400, 300), insets({ top: 20 }))
  expect(slack.y).toBe(130)
  expect(heldAgainst(rect(20, 150, 200, 40), rect(0, 0, 400, 300), insets({ top: 20 }))).toBe(false)
})

test('a sticky box pushed past its inset by the end of its containing block is riding', () => {
  // Above its inset rather than short of it, which is the state the
  // `position: static` test answers as pinned and this one does not.
  const box = rect(20, -60, 200, 40)
  const port = rect(0, 0, 400, 300)
  expect(stickySlack(box, port, insets({ top: 0 })).y).toBe(-60)
  expect(heldAgainst(box, port, insets({ top: 0 }))).toBe(false)
})

test('a bottom-sticky box is the same arithmetic against the far edge', () => {
  const port = rect(0, 0, 400, 300)
  // Sitting on `bottom: 10`: its foot is 10px above the port's.
  expect(stickySlack(rect(20, 250, 200, 40), port, insets({ bottom: 10 })).y).toBe(0)
  // Higher up the port, so there is still scroll to come before it pins.
  expect(stickySlack(rect(20, 150, 200, 40), port, insets({ bottom: 10 })).y).toBe(100)
})

test('an axis with no inset holds nothing', () => {
  const slack = stickySlack(rect(20, 0, 200, 40), rect(0, 0, 400, 300), insets({ top: 0 }))
  expect(slack.x).toBeNull()
  // Neither axis asking for anything is an element that never pins.
  expect(heldAgainst(rect(20, 0, 200, 40), rect(0, 0, 400, 300), insets({}))).toBe(false)
})

test('half a pixel is still on the inset, and more is not', () => {
  const port = rect(0, 0, 400, 300)
  expect(STICKY_SLACK).toBe(0.5)
  expect(heldAgainst(rect(20, 0.5, 200, 40), port, insets({ top: 0 }))).toBe(true)
  expect(heldAgainst(rect(20, -0.5, 200, 40), port, insets({ top: 0 }))).toBe(true)
  expect(heldAgainst(rect(20, 0.6, 200, 40), port, insets({ top: 0 }))).toBe(false)
})

test('the anchor point is the middle of the side the message took', () => {
  const box = rect(100, 200, 60, 40)
  expect(edgeOf(box, 'bottom')).toEqual({ x: 130, y: 240 })
  expect(edgeOf(box, 'top')).toEqual({ x: 130, y: 200 })
  expect(edgeOf(box, 'right')).toEqual({ x: 160, y: 220 })
  expect(edgeOf(box, 'left')).toEqual({ x: 100, y: 220 })
})

test('cutouts are the same when every number and every flag is', () => {
  expect(sameCutouts([cutout(10, 20, 30, 40)], [cutout(10, 20, 30, 40)])).toBe(true)
  expect(sameCutouts([cutout(10, 20, 30, 40)], [cutout(10, 21, 30, 40)])).toBe(false)
  expect(sameCutouts([cutout(10, 20, 30, 40, 8)], [cutout(10, 20, 30, 40, 9)])).toBe(false)
  expect(
    sameCutouts([cutout(10, 20, 30, 40)], [{ ...cutout(10, 20, 30, 40), interactive: false }]),
  ).toBe(false)
})

test('a different number of cutouts is a different set of them', () => {
  expect(sameCutouts([], [])).toBe(true)
  expect(sameCutouts([cutout(0, 0, 10, 10)], [])).toBe(false)
  expect(sameCutouts([cutout(0, 0, 10, 10)], [cutout(0, 0, 10, 10), cutout(0, 0, 10, 10)])).toBe(
    false,
  )
})

test('a hundredth of a pixel is a move, because the mask would show it', () => {
  // No tolerance at all — the follow's frames are told to write whenever the
  // page answers differently, and the mask rounds to the hundredth.
  expect(sameCutouts([cutout(10, 20, 30, 40)], [cutout(10.01, 20, 30, 40)])).toBe(false)
})

# Where is focus left when the element holding it is hidden, blurred or removed, and which way do two nodes in different trees compare?

The ring focus cannot leave decides where focus goes from where the page says
it is, and `packages/spotlight/src/focus.ts` reads that in four places:
`focusNow` counts a just-hidden element as nowhere, `FocusRing.settle` pays a
debt after `blur()` whether or not focus left, `FocusRing.destroy` gives focus
back once the popovers holding it are gone, and `treeOrder` sorts segments
whose roots may sit in different trees. **The question is what the browser
leaves in `document.activeElement` after each of those moves, and what
`compareDocumentPosition` answers across trees**, so that each rule rests on
something seen rather than assumed.

```bash
open index.html          # including Safari's answer
node run.mjs             # Playwright's Chromium, Firefox and WebKit
node run.mjs chrome      # the real installed Chrome
```

Every row is driven by script on load, never by Tab. A frame is a
`requestAnimationFrame` followed by a `setTimeout` of 0. Names are the `id` of
a fixture on the page, or `body`.

1. A focused button given `visibility: hidden`: `document.activeElement` at
   once, a microtask later, after one frame and after two.
2. The same for `display: none`.
3. Focus on an `<input>` inside a closed shadow root, then `blur()` on what
   `document.activeElement` names, which is the host.
4. Focus on an `<input>` inside a same-origin `srcdoc` `<iframe>`, then
   `blur()` on what `document.activeElement` names, which is the `iframe`.
5. Focus on a button before the popover, then on a button inside a
   `popover="manual"`, then `hidePopover()`: at once and after one frame.
6. The same, shown and focused again, with the popover removed from the
   document instead.
7. `scrollTo(0, 0)`, then `focus({ preventScroll: true })` on a button below
   the fold: `scrollY` before, at once and after one frame, and whether the
   button holds focus. Then, from the top again, a plain `focus()` on the same
   button and `scrollY` after one frame, so the row shows it can see a scroll:
   WebKit scrolls to a plainly focused element only on the next frame, so a
   reading taken at once would not tell the two apart there.
8. `compareDocumentPosition` between a node in an open shadow root and a node
   in another tree, both ways, for four pairs: (a) a light node after the
   host, (b) a light node before the host, (c) a light node made after the
   shadow content and put first in the body, before the host, and (d) the
   shadow trees of two hosts side by side. Each answer is `P` for
   `PRECEDING` or `F` for `FOLLOWING`, the shadow node's answer first, so
   `F/P` says the other node follows the shadow node and the shadow node
   precedes it. Every answer also carried `DISCONNECTED`. `run.mjs` reads row
   8 on four fresh loads per engine, and the cell lists the four.

## Seen on

| | Chrome 158.0.0.0 | Safari (by hand) | Chromium 159.0.8154.6 (Playwright) | Firefox 159.0 (Playwright) | WebKit 605.1.15 (Playwright) |
| --- | --- | --- | --- | --- | --- |
| 1. visibility: hidden | at once: hidden-by-visibility, microtask: hidden-by-visibility, one frame: hidden-by-visibility, two frames: body | not opened | at once: hidden-by-visibility, microtask: hidden-by-visibility, one frame: body, two frames: body | at once: hidden-by-visibility, microtask: hidden-by-visibility, one frame: body, two frames: body | at once: hidden-by-visibility, microtask: hidden-by-visibility, one frame: body, two frames: body |
| 2. display: none | at once: hidden-by-display, microtask: hidden-by-display, one frame: hidden-by-display, two frames: body | not opened | at once: hidden-by-display, microtask: hidden-by-display, one frame: hidden-by-display, two frames: body | at once: hidden-by-display, microtask: hidden-by-display, one frame: body, two frames: body | at once: hidden-by-display, microtask: hidden-by-display, one frame: body, two frames: body |
| 3. blur() out of a closed shadow root | before: closed-host, after blur(): body | not opened | before: closed-host, after blur(): body | before: closed-host, after blur(): closed-host | before: closed-host, after blur(): body |
| 4. blur() out of an iframe | before: frame, after blur(): body | not opened | before: frame, after blur(): body | before: frame, after blur(): body | before: frame, after blur(): frame |
| 5. popover hidden | at once: popover-button, one frame: body | not opened | at once: popover-button, one frame: body | at once: popover-button, one frame: body | at once: popover-button, one frame: body |
| 6. popover removed | at once: body | not opened | at once: body | at once: body | at once: body |
| 7. focus({ preventScroll: true }) | scrollY 0 → 0 at once, 0 after one frame, focus on below-the-fold; plain focus(): scrollY 0 → 3294 after one frame | not opened | scrollY 0 → 0 at once, 0 after one frame, focus on below-the-fold; plain focus(): scrollY 0 → 3294 after one frame | scrollY 0 → 0 at once, 0 after one frame, focus on below-the-fold; plain focus(): scrollY 0 → 3286 after one frame | scrollY 0 → 0 at once, 0 after one frame, focus on below-the-fold; plain focus(): scrollY 0 → 3280 after one frame |
| 8a. light node after the host (tree order `F/P`) | P/F, P/F, P/F, P/F | not opened | P/F, P/F, P/F, P/F | P/F, P/F, P/F, P/F | P/F, F/P, F/P, F/P |
| 8b. light node before the host (tree order `P/F`) | P/F, P/F, P/F, P/F | not opened | P/F, P/F, P/F, P/F | P/F, P/F, P/F, P/F | P/F, F/P, F/P, P/F |
| 8c. light node made later, before the host (tree order `P/F`) | F/P, F/P, F/P, F/P | not opened | F/P, F/P, F/P, F/P | P/F, P/F, P/F, P/F | F/P, P/F, F/P, F/P |
| 8d. two shadow trees (tree order `F/P`) | F/P, F/P, F/P, F/P | not opened | F/P, F/P, F/P, F/P | F/P, F/P, F/P, F/P | F/P, F/P, F/P, P/F |

macOS, 2026-11-30, through `run.mjs`.

**Safari was not opened.** No hand run in Safari was made when this page was
added, so every WebKit answer above is Playwright's WebKit, which is not
Safari, per [`spike/README.md`](../README.md). To add the column, open
`index.html` in Safari and read rows 1 to 8 off the page, then reload three
times and note row 8 each time. Nothing here is driven by Tab, so the macOS
*Keyboard navigation* setting does not matter.

## What it settled

What was seen, in the engines above, and no more:

- **A just-hidden element is still `document.activeElement` a microtask
  later**, in every engine, by `visibility: hidden` and by `display: none`.
  It was `body` after one frame in Firefox and WebKit, and after two in
  Chrome. Chromium still named it after one frame with `display: none`, and
  named `body` after one with `visibility: hidden`. In an earlier run the same day
  Chrome named `body` after one frame with `visibility: hidden`, so the frame
  it lets go on is not the same from one run to the next.
- **`blur()` out of a closed shadow root left focus on the host in
  Firefox**, and moved it to `body` in Chrome, Chromium and WebKit.
- **`blur()` out of an `<iframe>` left focus on the `iframe` in WebKit**, and
  moved it to `body` in Chrome, Chromium and Firefox.
- **A hidden popover left focus on `body`**, after one frame, and the button
  that held focus before it was not given it back. Straight after
  `hidePopover()` every engine still named the button inside.
- **A removed popover left focus on `body` at once**, with nothing given
  back.
- **`focus({ preventScroll: true })` on a button below the fold moved focus
  and not the page**, at once or a frame later, where a plain `focus()` on
  the same button scrolled it into view in every engine.
- **`compareDocumentPosition` across trees does not follow tree order, and
  differs between engines.** Every answer carried `DISCONNECTED`. In Chrome,
  Chromium and Firefox the light node read as preceding the shadow node
  whether it came before or after the host (8a and 8b), and the four loads
  agreed. Chrome and Chromium read the late light node of 8c as following the
  shadow node, where Firefox read it as preceding. In WebKit the answer to
  the same pair changed between loads, for every pair.

## Why it matters

- Rows 1 and 2 are why `focusNow` counts a hidden element as nowhere: the
  settle runs a microtask after the draw, and every engine still names the
  element then, so without that a target the step just hid would read as
  focus outside the ring, and be blurred and owed.
- Rows 3 and 4 are why `FocusRing.settle` pays a debt whether or not `blur()`
  moved focus: in Firefox and in WebKit respectively it did not, and focusing
  the home's stop is what takes focus out.
- Rows 5 and 6 are why `FocusRing.destroy` gives focus back: the popovers
  holding the way out and the last Next are removed, focus is left on `body`,
  and nothing gives it back on its own.
- Row 7 is why the give-back passes `preventScroll`: focus goes back without
  moving the page.
- Row 8 is why `treeOrder` climbs from host to host until both nodes are in
  one tree before it compares: across trees the answer is neither tree order
  nor the same from one engine, or one load, to the next.

## Revisiting

If an engine starts moving focus off a hidden element before the next
microtask, rows 1 and 2 change and `focusNow`'s "counts as nowhere" goes unused
but does no harm. If a popover starts restoring focus when it is hidden or
removed, the give-back in `FocusRing.destroy` competes with it. If Firefox
takes `blur()` out of a closed shadow root, or WebKit out of an `<iframe>`,
the field DESIGN.md says keeps keys until the words are up no longer does. If
every engine starts answering `compareDocumentPosition` in tree order across
trees, `treeOrder` could shrink, but only once every engine does. This page is
the check.

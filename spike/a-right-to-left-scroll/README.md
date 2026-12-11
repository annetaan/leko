# How does a right-to-left page scroll, and where does a layer over it go?

A right-to-left page lays its content out from the right edge, so content wider
than the screen hangs off to the left, and CSSOM View says its scroll offset
across runs from minus the limit to 0, with 0 at the start. An overlay that
takes the offset for the distance from the content's left edge, and is placed
at `left: 0` as wide as the scrollable area, lies to the right of the content,
in overflow nobody can scroll to: the part scrolled into is neither dimmed nor
blocked, and a scroll aimed at a target is held to 0 and lands at the start.
This page measures what an overlay has to know instead.

```bash
open index.html          # including Safari's answer
node run.mjs             # Playwright's Chromium, Firefox and WebKit
node run.mjs chrome      # the real installed Chrome
```

Every question is asked of documents of its own, in frames, so that the `dir`
on their root and body is the only one they have; each frame measures itself
and posts its answer back. The first four and the seventh are judged against
what Leko relies on, and `run.mjs` exits non-zero where one of them does not
hold.

1. The range across and down of a right-to-left document 3000px wide and of a
   right-to-left panel with `padding: 11px` inside it.
2. The range across the document with `dir` absent, `rtl` or `ltr` on the root
   and on the body, in six combinations.
3. An absolutely positioned box at `right: 0`, as wide and tall as the
   scrollable area (on the document, never less than `innerWidth` by
   `innerHeight`), at three offsets: is its left edge the left edge of what
   can be scrolled to, and did adding it change the scrollable area?
4. The glued pair — an absolutely positioned wrapper the size of the content
   holding a `position: sticky` child the size of the port, the arrangement
   [`a-sticky-target-pinning/`](../a-sticky-target-pinning/) measured left to
   right — in a right-to-left panel with `padding: 11px`, with three sets of
   insets, at five offsets.
5. The range of left-to-right panels laid out with `flex-direction:
   row-reverse` and `column-reverse`.
6. A page with a 15px classic scrollbar and nothing to scroll across, and a
   layer `max(scrollWidth, innerWidth)` wide, pinned left on a left-to-right
   page and right on a right-to-left one.
7. A panel with a 15px classic scrollbar, a 3px left border and a 6px right
   one, left to right and right to left, each with and without
   `scrollbar-gutter: stable both-edges`, scrolled to the middle of its range:
   where a box at `left: 0` is, less the offset, which is where the port
   begins, against the left border box edge plus `clientLeft`, the right
   border box edge less the right border and `clientWidth`, and the one of
   those two Leko reads; and the range across, and where the glued pair of
   question 4 is held.

## Seen on

Chromium 159.0.8154.6, Firefox 159.0 and WebKit 605.1.15 (`Version/27.2`),
all Playwright's, through `run.mjs`. macOS, 2026-12-10. Safari has not been
asked: the page draws the same answers for itself, so opening it in Safari
answers it, and until somebody does this is evidence about WebKit only.

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| 1. document across | [-2400, 0] | [-2400, 0] | [-2400, 0] |
| 1. panel across, down | [-600, 0], [0, 400] | [-600, 0], [0, 400] | [-600, 0], [0, 400] |
| 2. html – · body – | [0, 2400] | [0, 2400] | [0, 2400] |
| 2. html rtl · body – | [-2400, 0] | [-2400, 0] | [-2400, 0] |
| 2. html – · body rtl | [-2400, 0] | [-2400, 0] | [-2400, 0] |
| 2. html rtl · body rtl | [-2400, 0] | [-2400, 0] | [-2400, 0] |
| 2. html rtl · body ltr | [0, 2400] | [0, 2400] | **[0, 0]** |
| 2. html ltr · body rtl | [-2400, 0] | [-2400, 0] | **[0, 0]** |
| 3. pinned right, at three offsets | on, grew nothing | on, grew nothing | on, grew nothing |
| 4. wrapper `right: 0`, child `top`, `right` -11 | 5 of 5 | 5 of 5 | 5 of 5 |
| 4. wrapper `right: 0`, child `top`, `left` -11 | 2 of 5 | 2 of 5 | 2 of 5 |
| 4. wrapper `left: 0`, child `top`, `left` -11 | 0 of 5 | 0 of 5 | 0 of 5 |
| 5. row-reverse across, down | [-600, 0], [0, 400] | [-600, 0], [0, 400] | [-600, 0], [0, 400] |
| 5. column-reverse across, down | [0, 600], [-400, 0] | [0, 600], [-400, 0] | [0, 600], [-400, 0] |
| 6. classic scrollbar | none drawn | none drawn | scrollWidth 585 → 600, clientHeight 400 → 385, across [0, 15] and [-15, 0] |
| 7. left to right: port, `clientLeft`, right border, glued | none drawn: 3, 3, 3, 3 | none drawn: 3, 3, 3, 3 | 3, 3, 18, 3 |
| 7. right to left: port, `clientLeft`, right border, glued | none drawn: 3, 3, 3, 3 | none drawn: 3, 3, 3, 3 | 18, **3**, 18, 18 |
| 7. left to right, both edges: port, `clientLeft`, right border, glued | 18, 18, 33, **3** | none drawn: 3, 3, 3, 3 | 3, 3, 18, 3 |
| 7. right to left, both edges: port, `clientLeft`, right border, glued | 18, 18, **33**, **33** | none drawn: 3, 3, 3, 3 | 18, **3**, 18, 18 |
| 7. right to left, both edges: range across | **[-630, -30]** | [-600, 0] | [-630, 0] |

## What it settled

**A right-to-left surface scrolls from minus its limit to 0 across, and from 0
down, in all three engines**, the document and a panel alike. So an offset
across is not how far the port has gone into the content: that is the offset
less the least it can be, and a destination is held within that range rather
than within `[0, limit]`.

**The body's `direction` says which way the document scrolls.** With `dir` on
the root, on the body, on neither and on both, Chromium and Firefox follow the
body in every combination. WebKit follows it wherever it lets the page scroll
sideways at all; where the root and the body both say `dir` and disagree, it
lets the page scroll across neither way, and the content hanging off the far
side cannot be reached. A layer reading the body there is still placed over
what is on screen, because there is nothing else to cover.

**A layer pinned with `right: 0` and as wide as the scrollable area sits on
exactly what can be scrolled to, at every offset, and adds nothing to it**, on
the page and in a panel. Its space then begins at its own top-left corner,
which is the left edge of the scrollable area, so everything written inside it
is a distance from there as it is left to right.

**A glued pair on a right-to-left scrollport is the mirror of the left-to-right
one**: the wrapper pinned right, and the held child given `top` and `right`
insets of minus the panel's padding, is on the padding box at all five offsets.
The left-to-right insets under a wrapper pinned right are on it at two, and the
left-to-right pair as it stands is on it at none.

**A port begins at `clientLeft`, unless it is right to left and `clientLeft`
counts nothing past the border; then at its right border less its width.**
WebKit puts a right-to-left panel's classic scrollbar on its left and leaves it
out of `clientLeft`, which then names a point one scrollbar short of the port;
read from the right border, the port is where the box is. It keeps no gutter
for `both-edges`. Chromium draws a scrollbar here only where a gutter is kept,
counts the left one in `clientLeft`, and with `both-edges` keeps a gutter
between the right border and the port too, so the right border alone would be
a gutter out there. Firefox drew neither, and every reading agrees in it.

**A right-to-left range with a gutter kept ends short of 0, so a glide keeps
the offset the port took.** With `both-edges`, Chromium's panel scrolls across
`[-630, -30]`, ending short of the 0 the start is at by its two gutters, where
a range worked out from the scrollable area ends at 0. WebKit's and Firefox's
end at 0.

## What Chromium does that Leko does not turn

**A glued pair with a gutter on both edges is held a gutter off**, at 3 for a
port at 18 left to right and at 33 right to left.

## What it does not settle

**Other things reverse a scroller.** `flex-direction: row-reverse` gives a
left-to-right panel the range `[-600, 0]` across, and `column-reverse` gives
`[-400, 0]` down, the same in all three; `writing-mode: vertical-rl` is not
measured here. This page asks only about `direction`.

**A layer as wide as the window grows a page with a classic scrollbar.** With
nothing to scroll across, WebKit's document is 585px wide inside a 600px
window, and a box `innerWidth` wide adds the gutter to the scrollable area: the
page can then be scrolled 15px across, and a horizontal scrollbar takes 15px
off its height. Pinned right on a right-to-left page it does the same, the
other way. Neither Chromium nor Firefox drew a classic scrollbar here.

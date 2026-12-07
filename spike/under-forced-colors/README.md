# Under forced colors, does a masked translucent layer keep its colour and its hole, and are a transparent border and a transparent outline painted?

Under forced colors (a Windows contrast theme, or the same mode emulated) the
browser repaints the page in a short list of system colours. The tour dims the
page with a translucent layer and cuts its holes with a mask, and it edges
nothing by default. This page asks what that mode does to each piece: whether
the layer keeps its colour, with and without `forced-color-adjust: none`;
whether the `data:` URL mask still cuts the hole; whether a transparent
border and a transparent outline are painted; and whether a `box-shadow`
survives.

```bash
open index.html          # under a Windows contrast theme, or DevTools'
                         # Rendering panel, "Emulate CSS media feature
                         # forced-colors: active"
node run.mjs             # Playwright's Chromium, Firefox and WebKit
node run.mjs chrome      # the real installed Chrome
node run.mjs webkit      # one engine on its own
```

`run.mjs` loads the page and, for `forcedColors` `'none'` and then
`'active'`, calls `page.emulateMedia`, waits two frames, screenshots the page
and hands the screenshot to `window.spikeUnderForcedColors.read`, which reads
the pixels on a canvas. Opened by hand, the page prints the computed values
and says the pixels are judged by eye.

The cases, on a white ground:

- **Two layers** of `rgb(0 0 0 / 0.45)`, each cut with one rounded hole by
  the mask strings `Scrim.paint` writes (`packages/spotlight/src/scrim.ts`),
  the hole image copied from what `maskLayers` in
  `packages/spotlight/src/geometry.ts` makes for one cutout. The second
  carries `forced-color-adjust: none`. Each line gives the computed
  `background-color`, whether the layer dims the ground, and whether its hole
  is cut.
- **A `div` and a `<button>` with `border: 1px solid transparent`**, and **a
  shown `popover="manual"` box** with the same. A transparent border shows the
  box's own background, so it is painted where its pixel differs from the one
  just inside.
- **A `div` and a `<button>` with `outline: 2px solid transparent`**. It is
  painted where the pixel just outside the box differs from the ground.
- **A `div` with `box-shadow: 0 0 0 6px red`**.

## Seen on

`node run.mjs` and `node run.mjs chrome`, through Playwright 1.65.1 at a
viewport of 1280×800 and a `deviceScaleFactor` of 1, on 2026-12-07.

**Chromium 159.0.8154.6, Firefox 159.0 and Chrome 158.0.8127.108**, under
`forcedColors: 'active'`:

```text
(forced-colors: active) matches
forced-color-adjust known
layer: background-color rgba(255, 255, 255, 0.45); dims nothing (255,255,255), hole not judged (255,255,255)
layer, forced-color-adjust: none: background-color rgba(0, 0, 0, 0.45); dims (140,140,140), hole cut (255,255,255)
div, 1px transparent border: border-top-color rgb(0, 0, 0); painted (0,0,0 against 255,255,255)
button, 1px transparent border: border-top-color rgb(0, 0, 0); painted (0,0,0 against 255,255,255)
div, 2px transparent outline: outline-color rgb(0, 0, 0); painted (0,0,0)
button, 2px transparent outline: outline-color rgb(0, 0, 0); painted (0,0,0)
popover, 1px transparent border: border-top-color rgb(0, 0, 0); painted (0,0,0 against 255,255,255)
div, 6px red box-shadow: box-shadow none; not painted (255,255,255)
```

Firefox differs on one line: its `<button>` border is
`rgb(129, 127, 132)`, painted against the button's own `233,233,237`.

Under `forcedColors: 'none'` all three print what the page asks for: both
layers dim and cut their hole, no transparent border or outline is painted,
and the shadow is.

**WebKit 605.1.15 (`Version/27.2`)**, under `forcedColors: 'active'`:
`(forced-colors: active) matches`, `forced-color-adjust unknown`, and every
other line is the one it prints under `'none'`. Both layers keep
`rgba(0, 0, 0, 0.45)`, dim and cut their hole, no transparent border or
outline is painted, and the shadow is. The media query is answered and
nothing is repainted.

## What it does not answer

- **A real Windows contrast theme.** Every run above is Playwright's
  emulation, whose system colours are black on white. Nobody has opened the
  page under a contrast theme yet; whoever does adds the theme, the browser
  and what each line said.
- **Safari.** It has no forced colors mode, and Playwright's WebKit stands in
  for no Safari version.

## Why it matters

DESIGN.md, **Under forced colors the scrim keeps its dimming, and everything
else gets an edge**, gives the rules and cites this page for them: the
layer without the opt-out dims nothing, so `.leko-scrim` opts out; the hole
still cuts; a transparent border and outline are painted, so they are the
edges; a shadow is dropped, so a halo drawn only with one has no edge.

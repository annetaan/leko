import { afterEach, expect, test, vi } from 'vitest'
import { commands } from 'vitest/browser'

import { type Cutout, ease } from './geometry.js'
import { Scrim } from './scrim.js'
import { rectWithin, type Surface } from './surface.js'

// The scrim's own promises, tested through the styles it writes. What the
// mask looks like is geometry.test.ts's business; what is pinned here is that
// the right number of holes is on screen at the moments that matter.

const scrims: Scrim[] = []

afterEach(async () => {
  vi.useRealTimers()
  await commands.forcedColors(false)
  vi.restoreAllMocks()
  for (const scrim of scrims.splice(0)) scrim.destroy()
  for (const restore of gutters.splice(0)) restore()
  for (const box of boxes.splice(0)) box.remove()
  document.documentElement.removeAttribute('dir')
  window.scrollTo(0, 0)
})

function mountScrim(surface: Surface = { kind: 'document' }): Scrim {
  const made = new Scrim(surface)
  made.measure()
  made.resize()
  scrims.push(made)
  return made
}

/**
 * Stage a document scrollbar of `width`, which is a `clientWidth` that far
 * short of `innerWidth`. jsdom reports the same number for both, so there is no
 * gutter to be wrong about unless one is put there.
 */
function withGutter(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    get: () => window.innerWidth - width,
  })
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    get: () => window.innerHeight - width,
  })
  gutters.push(() => {
    delete (document.documentElement as unknown as { clientWidth?: number }).clientWidth
    delete (document.documentElement as unknown as { clientHeight?: number }).clientHeight
  })
}

const gutters: (() => void)[] = []

/** How many hole layers the mask carries, read the way `harness.ts` reads it. */
const holes = (scrim: Scrim): number => scrim.element.style.maskImage.split('url(').length - 1

test('an opening cuts one stretched hole per destination hole', () => {
  const scrim = mountScrim()
  scrim.converge(
    [
      { x: 100, y: 100, width: 120, height: 40, radius: 8, interactive: true },
      { x: 100, y: 300, width: 120, height: 40, radius: 8, interactive: false },
    ],
    scrim.seen(),
  )
  expect(holes(scrim)).toBe(2)
})

test('a story that opens onto no holes still converges rather than snapping dark', () => {
  // A first step that waits — no target, only `awaits` — heads for no holes at
  // all. The opening still starts from one stretched cutout, which the morph
  // that follows collapses, so the dark closes in instead of the page going
  // fully dimmed in a single frame.
  const scrim = mountScrim()
  scrim.converge([], scrim.seen())
  expect(holes(scrim)).toBe(1)
})

test('the viewport layer covers the scrollbar gutter rather than the layout viewport', () => {
  // DESIGN.md, **That layer is sized past the layout viewport on purpose, gutter
  // included**, and `spike/the-scrollbar-gutter/` is why that is safe to do.
  withGutter(15)
  const scrim = mountScrim({ kind: 'viewport' })
  expect(document.documentElement.clientWidth).toBe(window.innerWidth - 15)
  expect(scrim.element.style.width).toBe(`${window.innerWidth}px`)
  expect(scrim.element.style.height).toBe(`${window.innerHeight}px`)
})

test('the gutter going mid-step leaves the viewport layer covering everything', () => {
  // The application shortens the page under the tour — a filter empties a list,
  // a panel collapses — and the layer is never told. It is only right because the
  // number it was measured with did not depend on the scrollbar at all.
  withGutter(15)
  const scrim = mountScrim({ kind: 'viewport' })
  const drawn = scrim.element.style.width
  gutters.splice(0).forEach((restore) => restore())
  expect(document.documentElement.clientWidth).toBe(window.innerWidth)
  expect(scrim.element.style.width).toBe(drawn)
  expect(scrim.element.style.width).toBe(`${document.documentElement.clientWidth}px`)
})

/** A panel with more inside it than it shows, cleaned up after the test. */
function panel(style: Partial<CSSStyleDeclaration> = {}): HTMLElement {
  const box = document.createElement('div')
  Object.assign(box.style, {
    position: 'relative',
    width: '200px',
    height: '140px',
    overflow: 'auto',
    border: '7px solid black',
    padding: '11px',
    ...style,
  })
  const content = document.createElement('div')
  Object.assign(content.style, { width: '900px', height: '900px' })
  box.append(content)
  document.body.append(box)
  boxes.push(box)
  return box
}

const boxes: HTMLElement[] = []

test('a glued layer sits on the scrollport at every offset', () => {
  // DESIGN.md, **A layer glued to a scrollport is what `position: fixed` cannot
  // say**, and `spike/a-sticky-target-pinning/` measured this shape in four
  // engines before it was written here.
  const box = panel()
  const scrim = mountScrim({ kind: 'glued', element: box })
  const port = (): DOMRect => {
    const r = box.getBoundingClientRect()
    return new DOMRect(
      r.left + box.clientLeft,
      r.top + box.clientTop,
      box.clientWidth,
      box.clientHeight,
    )
  }

  for (const [x, y] of [
    [0, 0],
    [180, 240],
    [box.scrollWidth, box.scrollHeight],
  ]) {
    box.scrollTo(x!, y!)
    const on = scrim.element.getBoundingClientRect()
    const want = port()
    expect(on.left).toBeCloseTo(want.left, 1)
    expect(on.top).toBeCloseTo(want.top, 1)
    expect(on.width).toBeCloseTo(want.width, 1)
    expect(on.height).toBeCloseTo(want.height, 1)
  }
})

test('a glued layer does not grow the scroller it is mounted in', () => {
  const box = panel()
  const [w, h] = [box.scrollWidth, box.scrollHeight]
  mountScrim({ kind: 'glued', element: box })
  expect(box.scrollWidth).toBe(w)
  expect(box.scrollHeight).toBe(h)
})

// Right to left. A right-to-left surface scrolls from its right edge, so its
// layers are pinned there — DESIGN.md, **A right-to-left surface scrolls from
// its right edge, and its layers are pinned there**. What is asked of each is
// what is asked of a left-to-right one: the part on screen is dimmed and
// blocked wherever the surface has been scrolled to.

/** A right-to-left page wider and taller than the screen. */
function rightToLeftPage(): HTMLElement {
  document.documentElement.dir = 'rtl'
  const wide = document.createElement('div')
  Object.assign(wide.style, { width: '3000px', height: '3000px', position: 'relative' })
  document.body.append(wide)
  boxes.push(wide)
  return wide
}

/** A button placed `inline` from the start edge of `parent`, which is its right edge here. */
function button(parent: HTMLElement, inline: number, top: number): HTMLElement {
  const el = document.createElement('button')
  Object.assign(el.style, {
    position: 'absolute',
    insetInlineStart: `${inline}px`,
    top: `${top}px`,
    width: '120px',
    height: '40px',
  })
  parent.append(el)
  return el
}

/** The client box of `box` on screen. */
const portOf = (box: HTMLElement): DOMRect => {
  const r = box.getBoundingClientRect()
  return new DOMRect(
    r.left + box.clientLeft,
    r.top + box.clientTop,
    box.clientWidth,
    box.clientHeight,
  )
}

/** The layout viewport, which is what can be seen of the page. */
const screenRect = (): DOMRect =>
  new DOMRect(0, 0, document.documentElement.clientWidth, document.documentElement.clientHeight)

/**
 * Whether `scrim` dims all of `seen` and catches a press at each of its
 * corners and its middle, with no hole cut.
 */
function covers(scrim: Scrim, seen: DOMRect): void {
  const on = scrim.element.getBoundingClientRect()
  expect(on.left).toBeLessThanOrEqual(seen.left + 0.5)
  expect(on.top).toBeLessThanOrEqual(seen.top + 0.5)
  expect(on.right).toBeGreaterThanOrEqual(seen.right - 0.5)
  expect(on.bottom).toBeGreaterThanOrEqual(seen.bottom - 0.5)
  for (const [x, y] of [
    [seen.left + 2, seen.top + 2],
    [seen.right - 2, seen.top + 2],
    [seen.left + 2, seen.bottom - 2],
    [seen.right - 2, seen.bottom - 2],
    [seen.left + seen.width / 2, seen.top + seen.height / 2],
  ]) {
    expect(document.elementFromPoint(x!, y!)?.className).toBe('leko-block')
  }
}

test('a right-to-left document is covered wherever it is scrolled', () => {
  rightToLeftPage()
  for (const x of [-1e6, -1000, 0]) {
    window.scrollTo(x, 1200)
    const scrim = mountScrim()
    covers(scrim, screenRect())
    scrims.splice(scrims.indexOf(scrim), 1)
    scrim.destroy()
  }
})

test('a right-to-left scroller is covered wherever it is scrolled', () => {
  const box = panel({ direction: 'rtl' })
  for (const [x, y] of [
    [-1e6, 300],
    [-350, 120],
    [0, 0],
  ]) {
    box.scrollTo(x!, y!)
    const scrim = mountScrim({ kind: 'scroller', element: box })
    covers(scrim, portOf(box))
    scrims.splice(scrims.indexOf(scrim), 1)
    scrim.destroy()
  }
})

test('a glued layer sits on a right-to-left scrollport at every offset', () => {
  const box = panel({ direction: 'rtl' })
  const scrim = mountScrim({ kind: 'glued', element: box })
  for (const [x, y] of [
    [0, 0],
    [-180, 240],
    [-box.scrollWidth, box.scrollHeight],
  ]) {
    box.scrollTo(x!, y!)
    const on = scrim.element.getBoundingClientRect()
    const want = portOf(box)
    expect(on.left).toBeCloseTo(want.left, 1)
    expect(on.top).toBeCloseTo(want.top, 1)
    expect(on.width).toBeCloseTo(want.width, 1)
    expect(on.height).toBeCloseTo(want.height, 1)
  }
})

test('a hole in a right-to-left panel whose scrollbar takes room opens its whole target', () => {
  // `spike/a-right-to-left-scroll/`, question 7. Not a glued layer with a
  // gutter on both edges, which Chromium holds a gutter off — DESIGN.md, **A
  // right-to-left surface scrolls from its right edge, and its layers are
  // pinned there**.
  const sheet = document.createElement('style')
  sheet.textContent = '.barred::-webkit-scrollbar { width: 15px; height: 15px }'
  document.head.append(sheet)
  try {
    for (const [kind, gutter] of [
      ['scroller', 'auto'],
      ['glued', 'auto'],
      ['scroller', 'stable both-edges'],
    ] as const) {
      const box = panel({ direction: 'rtl', width: '300px', height: '200px' })
      box.style.setProperty('scrollbar-gutter', gutter)
      box.className = 'barred'
      const content = box.firstElementChild as HTMLElement
      content.style.position = 'relative'
      const target = button(content, 400, 300)
      target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
      const surface: Surface = { kind, element: box }
      const scrim = mountScrim(surface)
      const r = rectWithin(target, surface)
      scrim.set([
        {
          x: r.x - 8,
          y: r.y - 8,
          width: r.width + 16,
          height: r.height + 16,
          radius: 0,
          interactive: true,
        },
      ])
      const t = target.getBoundingClientRect()
      const at = (x: number): string => {
        const hit = document.elementFromPoint(x, t.top + t.height / 2)
        return hit === target ? 'target' : String(hit?.className)
      }
      expect(
        [at(t.left + 3), at(t.right - 3), at(t.left - 12), at(t.right + 12)],
        `${kind}, ${gutter}`,
      ).toEqual(['target', 'target', 'leko-block', 'leko-block'])
    }
  } finally {
    sheet.remove()
  }
})

test('a right-to-left layer does not grow what it is mounted in', () => {
  rightToLeftPage()
  const root = document.documentElement
  window.scrollTo(-1e6, 0)
  const page = [root.scrollWidth, root.scrollHeight, window.scrollX]
  mountScrim()
  expect([root.scrollWidth, root.scrollHeight, window.scrollX]).toEqual(page)

  for (const kind of ['scroller', 'glued'] as const) {
    const box = panel({ direction: 'rtl' })
    box.scrollTo(-1e6, 0)
    const scrolls = [box.scrollWidth, box.scrollHeight, box.scrollLeft]
    mountScrim({ kind, element: box })
    expect([box.scrollWidth, box.scrollHeight, box.scrollLeft]).toEqual(scrolls)
  }
})

test('the anchor marker sits on a right-to-left hole', () => {
  const wide = rightToLeftPage()
  const target = button(wide, 1300, 1500)
  const box = panel({
    direction: 'rtl',
    position: 'absolute',
    insetInlineStart: '1200px',
    top: '1700px',
  })
  wide.append(box)
  const content = box.firstElementChild as HTMLElement
  content.style.position = 'relative'
  const deep = button(content, 600, 500)

  for (const [surface, el, beside] of [
    [{ kind: 'document' }, target, button(wide, 1300, 1560)],
    [{ kind: 'scroller', element: box }, deep, button(content, 600, 550)],
  ] as const) {
    // Into the middle of the screen, which is a long way left of where either
    // surface starts.
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
    expect(surface.kind === 'scroller' ? box.scrollLeft : window.scrollX).toBeLessThan(0)
    const scrim = mountScrim(surface)
    scrim.set([{ ...rectWithin(el, surface), radius: 0, interactive: true }])
    scrim.anchorTo('bottom')
    const marker = document.querySelector('.leko-anchor')!.getBoundingClientRect()
    const t = el.getBoundingClientRect()
    expect(marker.left).toBeCloseTo(t.left + t.width / 2, 1)
    expect(marker.top).toBeCloseTo(t.bottom, 1)
    // And the hole the marker sits on is the only way through, with the
    // button just under it as blocked as the rest.
    expect(document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2)).toBe(el)
    const b = beside.getBoundingClientRect()
    expect(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.className).toBe(
      'leko-block',
    )
    scrims.splice(scrims.indexOf(scrim), 1)
    scrim.destroy()
  }
})

test('an opening on a right-to-left page starts from what is on screen', () => {
  rightToLeftPage()
  const box = panel({ direction: 'rtl' })
  window.scrollTo(-1000, 1200)
  box.scrollTo(-350, 120)
  for (const [surface, seen] of [
    [{ kind: 'document' }, () => new DOMRect(0, 0, window.innerWidth, window.innerHeight)],
    [{ kind: 'scroller', element: box }, () => portOf(box)],
  ] as const) {
    const scrim = mountScrim(surface)
    const from = scrim.seen()
    scrim.converge([hole(0)], from)
    const layer = scrim.element.getBoundingClientRect()
    const want = seen()
    expect(layer.left + from.x).toBeCloseTo(want.left, 1)
    expect(layer.top + from.y).toBeCloseTo(want.top, 1)
    expect(from.width).toBeCloseTo(want.width, 1)
    expect(from.height).toBeCloseTo(want.height, 1)
    // Inside the layer, which is all a cutout can be drawn in: a box outside
    // it is clipped to nothing and the opening has nothing to converge from.
    expect(from.x).toBeGreaterThanOrEqual(0)
    expect(from.x + from.width).toBeLessThanOrEqual(layer.width + 0.5)
  }
})

// The handover between the two frame loops this class has running. Which of
// them writes the mask at any moment is the scrim's own business — DESIGN.md,
// **A sticky target's hole is corrected on a frame loop, and that is the only
// exception to the ban** — so it is asked here rather than through the
// presenter. On a clock the test owns, because the claims are about frames.

const hole = (x: number): Cutout => ({
  x,
  y: 0,
  width: 60,
  height: 20,
  radius: 0,
  interactive: true,
})

const tick = async (count = 1): Promise<void> => {
  for (let n = 0; n < count; n++) {
    vi.advanceTimersByTime(16)
    await Promise.resolve()
  }
}

/** Long enough that a scroll during it is unambiguously during it. */
const MORPH = 320
const PAST_MORPH = 40

test('a follow armed during a morph waits for the morph to end', async () => {
  vi.useFakeTimers()
  const scrim = mountScrim()
  scrim.set([hole(0)])
  const port = new EventTarget()
  let asked = 0
  scrim.follow(() => {
    asked += 1
    return { cutouts: [hole(200)], onScreen: [hole(200)] }
  }, [port])

  scrim.morph([hole(100)], MORPH, ease)
  port.dispatchEvent(new Event('scroll'))
  await tick(4)
  // The morph is writing the mask, and two loops writing it would be two
  // answers a frame apart.
  expect(asked).toBe(0)

  await tick(PAST_MORPH)
  port.dispatchEvent(new Event('scroll'))
  await tick()
  expect(asked).toBeGreaterThan(0)
})

test('a shake gives the follow back when it ends', async () => {
  vi.useFakeTimers()
  const scrim = mountScrim()
  const port = new EventTarget()
  let asked = 0
  scrim.follow(() => {
    asked += 1
    return { cutouts: [hole(200)], onScreen: [hole(200)] }
  }, [port])
  scrim.set([hole(0)])

  port.dispatchEvent(new Event('scroll'))
  await tick()
  expect(asked).toBeGreaterThan(0)

  scrim.shake()
  const during = asked
  port.dispatchEvent(new Event('scroll'))
  await tick(4)
  expect(asked).toBe(during)

  // A refusal is not a step ending, so the hole goes on following its target
  // once the shake has finished shaking it.
  await tick(PAST_MORPH)
  port.dispatchEvent(new Event('scroll'))
  await tick()
  expect(asked).toBeGreaterThan(during)
})

// DESIGN.md, **A failed attempt**: under reduced motion a refusal dims the holes
// where they stand. Mocked at `matchMedia`, which is the one place `motion.ts`
// looks.

function reduced(): void {
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) =>
    query.includes('prefers-reduced-motion')
      ? ({ matches: true, media: query } as MediaQueryList)
      : matchMedia(query),
  )
}

/** The mask as the scrim last wrote it. */
const maskOf = (scrim: Scrim): { image: string; position: string } => ({
  image: scrim.element.style.maskImage,
  position: scrim.element.style.maskPosition,
})

/** Frames from a refusal's start to safely past its end, by gesture. */
const PAST = { shake: 23, dip: 26 }

test('under reduced motion a shake dims the holes where they are instead of moving them', async () => {
  vi.useFakeTimers()
  reduced()
  const scrim = mountScrim()
  scrim.set([hole(0), hole(200)])
  const settled = maskOf(scrim)
  expect(settled.image).not.toContain('fill-opacity')

  scrim.shake()
  let dimmed = 0
  for (let n = 0; n < PAST.dip; n++) {
    await tick()
    const now = maskOf(scrim)
    expect(now.position).toBe(settled.position)
    if (now.image.includes('fill-opacity')) dimmed += 1
  }
  expect(dimmed).toBeGreaterThan(0)
})

test('a dip ends with the mask exactly as it began', async () => {
  vi.useFakeTimers()
  reduced()
  const scrim = mountScrim()
  scrim.set([hole(0), hole(200)])
  const settled = maskOf(scrim)

  scrim.shake()
  await tick(PAST.dip)
  expect(maskOf(scrim)).toEqual(settled)
})

test.each(['shake', 'dip'] as const)(
  'a refusal while one is still on screen is absorbed, shake or dip (%s)',
  async (gesture) => {
    vi.useFakeTimers()
    if (gesture === 'dip') reduced()
    const scrim = mountScrim()
    scrim.set([hole(0)])
    const settled = maskOf(scrim)

    scrim.shake()
    await tick(10)
    expect(maskOf(scrim)).not.toEqual(settled)
    scrim.shake()
    // Past where the first ends, and well short of where a second begun at the
    // press would.
    await tick(PAST[gesture] - 10)
    expect(maskOf(scrim)).toEqual(settled)
  },
)

test('a dip cut short by the next draw leaves no hole dimmed', async () => {
  vi.useFakeTimers()
  reduced()
  const scrim = mountScrim()
  scrim.set([hole(0)])

  scrim.shake()
  await tick(6)
  expect(scrim.element.style.maskImage).toContain('fill-opacity')
  scrim.set([hole(100)])
  expect(scrim.element.style.maskImage).not.toContain('fill-opacity')
  await tick(PAST.dip)
  expect(scrim.element.style.maskImage).not.toContain('fill-opacity')
})

test('a dip gives the follow back when it ends', async () => {
  vi.useFakeTimers()
  reduced()
  const scrim = mountScrim()
  const port = new EventTarget()
  let asked = 0
  scrim.follow(() => {
    asked += 1
    return { cutouts: [hole(200)], onScreen: [hole(200)] }
  }, [port])
  scrim.set([hole(0)])

  port.dispatchEvent(new Event('scroll'))
  await tick()
  expect(asked).toBeGreaterThan(0)

  scrim.shake()
  const during = asked
  port.dispatchEvent(new Event('scroll'))
  await tick(4)
  expect(asked).toBe(during)

  await tick(PAST_MORPH)
  port.dispatchEvent(new Event('scroll'))
  await tick()
  expect(asked).toBeGreaterThan(during)
})

test.runIf(CSS.supports('forced-color-adjust: none'))(
  'the scrim opts out of forced colors where the engine knows the property',
  () => {
    const scrim = mountScrim()
    expect(scrim.element.style.forcedColorAdjust).toBe('none')
    expect(document.querySelector<HTMLElement>('.leko-blocking')!.style.forcedColorAdjust).toBe('')
  },
)

test('under forced colors the scrim still dims with its own colour', async (ctx) => {
  if (!(await commands.forcedColors(true))) {
    ctx.skip('this engine repaints nothing under forced colors')
  }
  const scrim = mountScrim()
  expect(getComputedStyle(scrim.element).backgroundColor).toBe('rgba(0, 0, 0, 0.45)')
})

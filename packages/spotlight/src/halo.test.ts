import { afterEach, expect, test } from 'vitest'
import { commands } from 'vitest/browser'

import { type Cutout, ease } from './geometry.js'
import { type HaloMode, Scrim } from './scrim.js'
import { rectWithin } from './surface.js'

// The halo is paint for the host to style — DESIGN.md, **The halo**. These pin
// down the two things it promises: it frames the right holes with the right one
// marked open, and it never gets between the user and an open hole, which
// DESIGN.md argues under **Paint only, and outside the hole by construction**.

const scrims: Scrim[] = []
const cleanup: HTMLElement[] = []

afterEach(async () => {
  for (const scrim of scrims.splice(0)) scrim.destroy()
  for (const el of cleanup.splice(0)) el.remove()
  document.documentElement.style.removeProperty('--leko-halo-outline')
  await commands.forcedColors(false)
})

function mountScrim(halo?: HaloMode): Scrim {
  const made = new Scrim({ kind: 'document' }, halo)
  made.measure()
  made.resize()
  scrims.push(made)
  return made
}

function halos(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('.leko-halo')]
}

const cutout = (x: number, y: number, interactive = false): Cutout => ({
  x,
  y,
  width: 120,
  height: 40,
  radius: 8,
  interactive,
})

test('a haloed scrim frames each cutout, and marks the open one', () => {
  mountScrim('return').set([cutout(100, 100, true), cutout(100, 300)])

  const framed = halos()
  expect(framed.length).toBe(2)
  expect(framed[0]!.style.left).toBe('100px')
  expect(framed[0]!.style.top).toBe('100px')
  expect(framed[0]!.style.width).toBe('120px')
  expect(framed[0]!.style.borderRadius).toBe('8px')
  expect(framed[0]!.hasAttribute('data-open')).toBe(true)
  expect(framed[1]!.hasAttribute('data-open')).toBe(false)
})

test('a frame carries a transparent outline until a host sets one', () => {
  mountScrim('return').set([cutout(100, 100, true), cutout(100, 300)])

  for (const frame of halos()) {
    const style = getComputedStyle(frame)
    expect(style.outlineStyle).toBe('solid')
    expect(style.outlineWidth).toBe('2px')
    expect(style.outlineColor).toBe('rgba(0, 0, 0, 0)')
  }
})

test('under forced colors every frame is outlined, the open one and the shown ones', async (ctx) => {
  if (!(await commands.forcedColors(true))) {
    ctx.skip('this engine repaints nothing under forced colors')
  }
  mountScrim('return').set([cutout(100, 100, true), cutout(100, 300)])

  const framed = halos()
  expect(framed.length).toBe(2)
  for (const frame of framed) {
    expect(getComputedStyle(frame).outlineColor).not.toBe('rgba(0, 0, 0, 0)')
  }
})

test("a host's outline is the one forced colors repaints", async (ctx) => {
  if (!(await commands.forcedColors(true))) {
    ctx.skip('this engine repaints nothing under forced colors')
  }
  document.documentElement.style.setProperty('--leko-halo-outline', '3px solid red')
  mountScrim('return').set([cutout(100, 100, true)])

  const style = getComputedStyle(halos()[0]!)
  expect(style.outlineWidth).toBe('3px')
  expect(style.outlineColor).not.toBe('rgb(255, 0, 0)')
})

test('a scrim that is not haloed frames nothing', () => {
  mountScrim().set([cutout(100, 100, true)])
  expect(halos().length).toBe(0)
})

test('the frame catches nothing over the hole it sits on', () => {
  const target = document.createElement('button')
  Object.assign(target.style, {
    position: 'fixed',
    left: '100px',
    top: '100px',
    width: '120px',
    height: '40px',
  })
  document.body.append(target)
  cleanup.push(target)

  mountScrim('return').set([
    { ...rectWithin(target, { kind: 'document' }), radius: 8, interactive: true },
  ])

  // The frame really is over the point being tested — otherwise the assertion
  // below would pass with the halo anywhere at all.
  const frame = halos()[0]!.getBoundingClientRect()
  expect(frame.left <= 160 && 160 <= frame.right).toBe(true)
  expect(frame.top <= 120 && 120 <= frame.bottom).toBe(true)

  // And the hit goes through it, to the element the step opened.
  expect(document.elementFromPoint(160, 120)).toBe(target)
})

test('returning halos leave for the length of a morph and fade back with the holes', async () => {
  const drawn = mountScrim('return')
  drawn.set([cutout(100, 100, true), cutout(100, 300)])

  const arriving = drawn.morph([cutout(500, 100, true)], 60, ease)
  // DESIGN.md, **What a morph does to the halo is the host's choice, `halo` on
  // the options**, for what each mode paints. `undefined` is
  // `prefers-reduced-motion` applying the change outright, and the halo goes with
  // it: placed already, nothing to wait for.
  if (arriving) {
    // Gone by fading rather than by a cut: transparent, with the transition
    // that carries every appearance and disappearance still on the element.
    expect(halos().every((el) => el.style.opacity === '0')).toBe(true)
    expect(await arriving).toBe(true)
  }

  // One hole now, so one frame — the collapsed leftover of the departing
  // cutout earns none — and it sits on the destination, fading back in.
  const framed = halos()
  expect(framed.length).toBe(1)
  expect(framed[0]!.style.opacity).toBe('1')
  expect(framed[0]!.style.left).toBe('500px')
  expect(framed[0]!.hasAttribute('data-open')).toBe(true)
  expect(getComputedStyle(framed[0]!).transitionProperty).toContain('opacity')
})

test('following halos stay on and ride the morph to the destination', async () => {
  const drawn = mountScrim('follow')
  drawn.set([cutout(100, 100, true), cutout(100, 300)])

  const arriving = drawn.morph([cutout(500, 100, true)], 60, ease)
  if (arriving) {
    // Nothing left for the flight: both frames are on — the departing hole
    // keeps its frame while it shrinks away — and the surviving one already
    // wears the destination's flag.
    const flying = halos()
    expect(flying.length).toBe(2)
    expect(flying.every((el) => el.style.opacity === '1')).toBe(true)
    expect(flying[0]!.hasAttribute('data-open')).toBe(true)
    expect(await arriving).toBe(true)
  }

  // Landed: the collapsed leftover's frame is taken away, and the one that
  // rode sits exactly on the destination.
  const framed = halos()
  expect(framed.length).toBe(1)
  expect(framed[0]!.style.opacity).toBe('1')
  expect(framed[0]!.style.left).toBe('500px')
  expect(framed[0]!.style.width).toBe('120px')
  expect(framed[0]!.hasAttribute('data-open')).toBe(true)
})

test('under a curve that overshoots, the halo stays on the hole the mask draws', async () => {
  const drawn = mountScrim('follow')
  drawn.set([cutout(100, 100, true)])

  const arriving = drawn.morph([cutout(300, 100, true)], 200, () => 2)
  if (arriving) {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    // Mid-flight, on a curve that has already gone past the destination.
    expect(halos()[0]!.style.left).toBe('300px')
    expect(drawn.element.style.maskPosition).toBe('0px 0px, 300px 100px')
  }
})

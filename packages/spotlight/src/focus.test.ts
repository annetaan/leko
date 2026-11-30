import { expect, test } from 'vitest'

import { debt, ends, giveBackTo, neighbour, treeOrder } from './focus.js'

// `neighbour` and `debt` take plain values. `ends`, `treeOrder` and
// `giveBackTo` need a page and are driven through one below. The listeners and
// `.focus()` are driven through a real page in all three browsers by
// `leko.test.ts`.

test('forward walks the ring and wraps at the end', () => {
  expect(neighbour([true, true, true], 0, false)).toBe(1)
  expect(neighbour([true, true, true], 1, false)).toBe(2)
  expect(neighbour([true, true, true], 2, false)).toBe(0)
})

test('backward walks it the other way and wraps at the start', () => {
  expect(neighbour([true, true, true], 2, true)).toBe(1)
  expect(neighbour([true, true, true], 1, true)).toBe(0)
  expect(neighbour([true, true, true], 0, true)).toBe(2)
})

test('a ring of one sends focus back where it was', () => {
  // A step with no next control and no open region: the way out, alone. Tab
  // has nowhere else to be, which is the truth of that moment.
  expect(neighbour([true], 0, false)).toBe(0)
  expect(neighbour([true], 0, true)).toBe(0)
})

test('from nowhere, each direction lands on the end it was heading for', () => {
  // `focus.ts` says when `from` is `-1`. There is no segment to be the neighbour
  // of, so the ring is entered at the end that direction would have reached.
  expect(neighbour([true, true, true], -1, false)).toBe(0)
  expect(neighbour([true, true, true], -1, true)).toBe(2)
})

test('an empty ring has nowhere to send anything', () => {
  expect(neighbour([], -1, false)).toBe(-1)
  expect(neighbour([], 2, true)).toBe(-1)
})

test('a segment with no stop right now is stepped over', () => {
  expect(neighbour([true, false, true], 0, false)).toBe(2)
  expect(neighbour([true, false, true], 2, true)).toBe(0)
  expect(neighbour([true, false, true], 2, false)).toBe(0)
  expect(neighbour([false, true, false], 1, false)).toBe(1)
})

test('from nowhere, the first segment with a stop in that direction', () => {
  expect(neighbour([false, true, true, false], -1, false)).toBe(1)
  expect(neighbour([false, true, true, false], -1, true)).toBe(2)
})

test('a ring with no stop anywhere has nowhere to send anything', () => {
  expect(neighbour([false, false], 0, false)).toBe(-1)
  expect(neighbour([false, false], -1, true)).toBe(-1)
})

test('focus outside the ring is blurred and owed', () => {
  expect(debt('outside', false, false)).toEqual({ blur: true, owed: true })
  expect(debt('outside', true, true)).toEqual({ blur: true, owed: true })
})

test('focus in the ring is left and owes nothing', () => {
  expect(debt('ring', false, true)).toEqual({ blur: false, owed: false })
  expect(debt('ring', true, false)).toEqual({ blur: false, owed: false })
})

test('focus on nothing after the ring had it is owed', () => {
  expect(debt('nowhere', false, true)).toEqual({ blur: false, owed: true })
})

test('focus on nothing that was owed stays owed', () => {
  expect(debt('nowhere', true, false)).toEqual({ blur: false, owed: true })
})

test('focus on nothing that the ring never had owes nothing', () => {
  expect(debt('nowhere', false, false)).toEqual({ blur: false, owed: false })
})

// `ends`, `treeOrder` and `giveBackTo` need a page, so these run in the browser
// project with the rest.

const mounted: HTMLElement[] = []
const mount = (html: string): HTMLElement => {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  mounted.push(host)
  return host
}

const attach = (host: Element, html: string, init: Partial<ShadowRootInit> = {}): ShadowRoot => {
  const root = host.attachShadow({ mode: 'open', ...init })
  root.innerHTML = html
  return root
}

test('the ends of a segment are the first and last places Tab would land', () => {
  const host = mount('<p>text</p><button id="a">a</button><span>x</span><a href="#" id="b">b</a>')
  const found = ends([host])!
  expect(found.first.id).toBe('a')
  expect(found.last.id).toBe('b')
  for (const el of mounted.splice(0)) el.remove()
})

test('a root that is itself focusable is its own first stop', () => {
  // The ordinary step: the target is the button, and there is nothing inside it.
  const host = mount('<button id="only">only</button>')
  const found = ends([host.firstElementChild!])!
  expect(found.first.id).toBe('only')
  expect(found.last.id).toBe('only')
  for (const el of mounted.splice(0)) el.remove()
})

test('several roots are one segment, in the order they were given', () => {
  const host = mount('<button id="one">1</button><button id="two">2</button>')
  const [one, two] = [...host.children] as HTMLElement[]
  const found = ends([one!, two!])!
  expect(found.first.id).toBe('one')
  expect(found.last.id).toBe('two')
  for (const el of mounted.splice(0)) el.remove()
})

test('a segment with nothing to focus in it has no ends', () => {
  // A message with no next control on it. It is drawn, and it is not a stop.
  const host = mount('<p>just words</p>')
  expect(ends([host])).toBeUndefined()
  for (const el of mounted.splice(0)) el.remove()
})

test('a disabled control is not a stop', () => {
  const host = mount('<button id="a" disabled>a</button><button id="b">b</button>')
  const found = ends([host])!
  expect(found.first.id).toBe('b')
  expect(found.last.id).toBe('b')
  for (const el of mounted.splice(0)) el.remove()
})

test('something display:none is not a stop', () => {
  const host = mount('<button id="a" style="display:none">a</button><button id="b">b</button>')
  const found = ends([host])!
  expect(found.first.id).toBe('b')
  for (const el of mounted.splice(0)) el.remove()
})

test('something inside a visibility:hidden box is not a stop', () => {
  // Inherited rather than set on the button, the way a hidden message hides
  // its control.
  const host = mount(
    '<div style="visibility:hidden"><button id="a">a</button></div><button id="b">b</button>',
  )
  const found = ends([host])!
  expect(found.first.id).toBe('b')
  expect(found.last.id).toBe('b')
  for (const el of mounted.splice(0)) el.remove()
})

test('something at opacity 0 is still a stop', () => {
  const host = mount('<button id="a" style="opacity:0">a</button><button id="b">b</button>')
  const found = ends([host])!
  expect(found.first.id).toBe('a')
  for (const el of mounted.splice(0)) el.remove()
})

test('a stop inside an open shadow root is a stop of the segment', () => {
  const host = mount('<button id="a">a</button><div></div>')
  attach(host.lastElementChild!, '<button id="b">b</button>')
  const found = ends([host])!
  expect(found.first.id).toBe('a')
  expect(found.last.id).toBe('b')
  for (const el of mounted.splice(0)) el.remove()
})

test('a focusable host is its own first stop, before its shadow root', () => {
  const host = mount('<div tabindex="0" id="h">h</div>')
  attach(host.firstElementChild!, '<button id="s1">1</button><button id="s2">2</button>')
  const found = ends([host])!
  expect(found.first.id).toBe('h')
  expect(found.last.id).toBe('s2')
  for (const el of mounted.splice(0)) el.remove()
})

test('a host that delegates focus is not a stop', () => {
  // It still matches the selector list, which is the point.
  const host = mount('<div tabindex="0" id="h">h</div>')
  attach(host.firstElementChild!, '<button id="s1">1</button><button id="s2">2</button>', {
    delegatesFocus: true,
  })
  const found = ends([host])!
  expect(found.first.id).toBe('s1')
  expect(found.last.id).toBe('s2')
  for (const el of mounted.splice(0)) el.remove()
})

test('a slotted child is a stop where its slot sits', () => {
  const host = mount('<div><button slot="a" id="la">light</button></div>')
  attach(
    host.firstElementChild!,
    '<button id="s1">1</button><slot name="a"></slot><button id="s2">2</button>',
  )
  const found = ends([host])!
  expect(found.first.id).toBe('s1')
  expect(found.last.id).toBe('s2')
  for (const el of mounted.splice(0)) el.remove()
})

test('a slot outside any shadow root is walked through its children', () => {
  // It renders them and Tab lands on them, but nothing is assigned to it.
  const host = mount('<slot><button id="b">b</button></slot>')
  const found = ends([host])!
  expect(found.first.id).toBe('b')
  expect(found.last.id).toBe('b')
  for (const el of mounted.splice(0)) el.remove()
})

test('a stop two shadow roots down is a stop', () => {
  const host = mount('<div></div>')
  const outer = attach(host.firstElementChild!, '<div></div>')
  attach(outer.firstElementChild!, '<button id="deep">deep</button>')
  const found = ends([host])!
  expect(found.first.id).toBe('deep')
  expect(found.last.id).toBe('deep')
  for (const el of mounted.splice(0)) el.remove()
})

test('a closed shadow root is not walked', () => {
  const host = mount('<button id="a">a</button><div tabindex="0" id="closed">c</div>')
  host.lastElementChild!.attachShadow({ mode: 'closed' }).innerHTML = '<button>inside</button>'
  const found = ends([host])!
  expect(found.first.id).toBe('a')
  expect(found.last.id).toBe('closed')
  for (const el of mounted.splice(0)) el.remove()
})

test('tree order crosses shadow boundaries', () => {
  const host = mount('<div id="h"><span id="light">light</span></div><div id="sib"></div>')
  const [h, sib] = [...host.children]
  const inner = attach(h!, '<i>inner</i>').firstElementChild!
  const other = attach(sib!, '<b>other</b>').firstElementChild!
  const light = h!.firstElementChild!
  expect([other, light, inner, h!].toSorted(treeOrder)).toEqual([h, inner, light, other])
  expect(treeOrder(inner, inner)).toBe(0)
  for (const el of mounted.splice(0)) el.remove()
})

test('focus goes back to where it was when it is on nothing', () => {
  const button = mount('<button>origin</button>').querySelector('button')!
  expect(giveBackTo(button, 'nowhere')).toBe(button)
  for (const el of mounted.splice(0)) el.remove()
})

test('focus somewhere is left where it is', () => {
  const button = mount('<button>origin</button>').querySelector('button')!
  expect(giveBackTo(button, 'ring')).toBeUndefined()
  expect(giveBackTo(button, 'outside')).toBeUndefined()
  for (const el of mounted.splice(0)) el.remove()
})

test('an origin that is gone or hidden is not given focus', () => {
  const host = mount('<button id="gone">gone</button><button style="display:none">hidden</button>')
  const [gone, hidden] = [...host.querySelectorAll('button')]
  gone!.remove()
  expect(giveBackTo(gone, 'nowhere')).toBeUndefined()
  expect(giveBackTo(hidden, 'nowhere')).toBeUndefined()
  for (const el of mounted.splice(0)) el.remove()
})

test('a tour begun with focus on nothing gives nothing back', () => {
  expect(giveBackTo(undefined, 'nowhere')).toBeUndefined()
})

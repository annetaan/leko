/**
 * The ring focus cannot leave while a tour is drawn.
 *
 * The scrim blocks the pointer with rectangles, and a rectangle stops a click.
 * It does not stop Tab. Without this, a step that shows a hole it did not open
 * is a step whose target can still be reached, operated and navigated away
 * from, one key at a time.
 *
 * DESIGN.md argues what this is for under **A hole, and whether it is open**
 * and **The ring focus cannot leave**.
 */

/**
 * What counts as a stop for Tab.
 *
 * A hand-written list, because there is no way to ask the platform. It is the
 * usual one, and what it gets wrong it gets wrong in the safe direction: a stop
 * this misses is a stop inside a segment, which Tab reaches anyway because
 * nothing here reorders what is between two ends.
 */
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'details > summary',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * A place Tab can land: focusable HTML, or focusable SVG. Both carry `focus()`,
 * and nothing else in the ring is asked of a stop.
 */
type Stop = HTMLElement | SVGElement

/**
 * Whether an element is somewhere Tab would actually land.
 *
 * `checkVisibility` is the honest answer and is not everywhere yet, so an
 * element with no offset parent stands in for it. A `position: fixed` element
 * has no offset parent either and is perfectly visible, which is why that is
 * asked separately. SVG has no offset parents at all, so where
 * `checkVisibility` is missing an SVG stop is taken at its word.
 *
 * `visibilityProperty` because the message goes away by `visibility` and stays
 * in the tree (`Message.hide`). Without it the message's control counts as a
 * stop during a morph, and a redirect into it goes nowhere. `opacityProperty`
 * is left out: Tab still lands on something at opacity 0, and the message
 * fades in from 0, so a Tab pressed while it fades in would step over its
 * control. An engine whose method predates the option ignores it, as under
 * **Which of several matches a selector means** in DESIGN.md.
 */
const reachable = (el: Stop): boolean => {
  if (el.checkVisibility) return el.checkVisibility({ visibilityProperty: true })
  if (!(el instanceof HTMLElement)) return true
  return el.offsetParent !== null || getComputedStyle(el).position === 'fixed'
}

/**
 * Where a redirect lands, as an index into the ring.
 *
 * Pure. `open` has one entry per segment, saying whether it has a stop right
 * now, and a segment without one is stepped over. The answer is `-1` where no
 * segment has a stop, and `from` itself where it is the only one that does.
 *
 * `from` is the segment focus was last in, or `-1` where it was nowhere: a tour
 * that has just been drawn, or a host that moved focus itself. Forward from
 * nowhere is the first segment with a stop and backward from nowhere is the
 * last, which is what a ring with no history should do in each direction.
 */
export function neighbour(open: readonly boolean[], from: number, backward: boolean): number {
  const count = open.length
  const step = backward ? -1 : 1
  const start = from < 0 ? (backward ? count - 1 : 0) : from + step
  for (let i = 0; i < count; i += 1) {
    const at = (((start + i * step) % count) + count) % count
    if (open[at]) return at
  }
  return -1
}

type Place = 'nowhere' | 'ring' | 'outside'

/**
 * What a step boundary does with focus: whether to take it off where it is,
 * and whether the ring owes it somewhere afterwards.
 *
 * Pure. `inside` is whether focus was last seen inside the ring, which is how
 * focus on nothing tells focus Leko took away from focus it never had.
 */
export function debt(
  place: Place,
  owed: boolean,
  inside: boolean,
): { readonly blur: boolean; readonly owed: boolean } {
  if (place === 'outside') return { blur: true, owed: true }
  if (place === 'ring') return { blur: false, owed: false }
  return { blur: false, owed: owed || inside }
}

/**
 * Where focus goes when the tour ends, or `undefined` where it stays.
 *
 * Reads computed style, like {@link ends}, so a removed or hidden origin is
 * given nothing.
 */
export function giveBackTo(origin: Stop | undefined, now: Place): Stop | undefined {
  return now === 'nowhere' && origin !== undefined && reachable(origin) ? origin : undefined
}

const hosts = (node: Node): Node[] => {
  const nodes = [node]
  for (let root = node.getRootNode(); root instanceof ShadowRoot;) {
    nodes.push(root.host)
    root = root.host.getRootNode()
  }
  return nodes
}

/**
 * Shadow-including tree order: a host, then its shadow tree, then its light
 * children, across any number of shadow boundaries.
 *
 * `compareDocumentPosition` alone will not do. Two nodes in different trees
 * answer `DOCUMENT_POSITION_DISCONNECTED` with a direction left to the engine:
 * the same pair gives `PRECEDING` in WebKit and `FOLLOWING` in Chromium and
 * Firefox. So each side climbs from host to host until the two meet in one
 * tree, and the order is decided there.
 */
export function treeOrder(a: Node, b: Node): number {
  const ours = hosts(a)
  const theirs = hosts(b)
  for (const [i, x] of ours.entries()) {
    const j = theirs.findIndex((y) => y.getRootNode() === x.getRootNode())
    if (j === -1) continue
    const y = theirs[j]!
    if (x === y) return i === j ? 0 : i === 0 ? -1 : 1
    return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
  }
  return 0
}

const isStop = (el: Element): el is Stop =>
  (el instanceof HTMLElement || el instanceof SVGElement) &&
  el.matches(FOCUSABLE) &&
  !el.shadowRoot?.delegatesFocus &&
  reachable(el)

const flat = (el: Element): Iterable<Element> => {
  if (el.shadowRoot) return el.shadowRoot.children
  if (el instanceof HTMLSlotElement && el.getRootNode() instanceof ShadowRoot) {
    return el.assignedElements({ flatten: true })
  }
  return el.children
}

/**
 * The first and last places Tab would land inside `roots`, or `undefined` where
 * there are none.
 *
 * The walk is over the flat tree, the order sequential navigation takes: into
 * open shadow roots and through slots. DESIGN.md, **The ring focus cannot
 * leave**, says which rules that is and why a closed shadow root is not walked.
 * A root counts as its own first stop when it is focusable, which is the
 * ordinary case: a step whose target is the button.
 */
export function ends(roots: readonly Element[]): { first: Stop; last: Stop } | undefined {
  const stops: Stop[] = []
  const walk = (el: Element): void => {
    if (isStop(el)) stops.push(el)
    for (const child of flat(el)) walk(child)
  }
  for (const root of roots) walk(root)
  const first = stops[0]
  const last = stops[stops.length - 1]
  return first && last ? { first, last } : undefined
}

interface Segment {
  readonly roots: readonly Element[]
}

/**
 * Where focus really is, across shadow boundaries.
 *
 * `document.activeElement` stops at a shadow host, and a step whose target is
 * inside one would otherwise never look like it was on a segment's edge.
 */
const active = (): Element | null => {
  let el = document.activeElement
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement
  return el
}

const holder = (segments: readonly Segment[], path: readonly EventTarget[]): number =>
  segments.findIndex((segment) => segment.roots.some((r) => path.includes(r)))

/**
 * A node and everything above it, stepping out of each shadow root to its
 * host: the list `composedPath` gives for an event on that node.
 */
const ancestors = (node: Node): Node[] => {
  const nodes: Node[] = []
  for (let at: Node | null = node; at; at = at instanceof ShadowRoot ? at.host : at.parentNode) {
    nodes.push(at)
  }
  return nodes
}

/**
 * Where focus is now, and the element holding it. An element just hidden
 * still holds focus and counts as nowhere: DESIGN.md, **The ring focus cannot
 * leave**.
 */
const focusNow = (segments: readonly Segment[]): { place: Place; el?: Stop } => {
  const el = active()
  if (el === document.body || !(el instanceof HTMLElement || el instanceof SVGElement)) {
    return { place: 'nowhere' }
  }
  if (!reachable(el)) return { place: 'nowhere' }
  return { place: holder(segments, ancestors(el)) === -1 ? 'outside' : 'ring', el }
}

/**
 * A ring of segments, and a net that puts focus back in it.
 *
 * **Nothing here reorders what Tab does.** The ring is put in shadow-including
 * tree order, which for the segments a tour hands over is the order Tab already
 * takes, and then Tab walks it on its own. The step's target sits in the middle
 * of the page and Leko's chrome is appended to the end of the body, so what
 * falls out is target, then the message, then the way out. This catches only
 * the two moments Tab would walk out of the ring.
 *
 * **At a step boundary it also takes focus off what the ring cannot hold**,
 * and hands focus it took away to the home a {@link set} names. DESIGN.md
 * says when under **The ring focus cannot leave**.
 *
 * **At the end it gives focus back** to where it was when the ring was made,
 * where Leko left it on nothing. DESIGN.md says when under **The ring focus
 * cannot leave**.
 *
 * **It is a net rather than a promise.** A positive `tabindex` in the host page,
 * an `iframe` inside a segment, or a host moving focus on its own can all put
 * focus somewhere this did not plan for. What happens then is one bounce back
 * into the ring rather than anything worse, and DESIGN.md lists the ones that
 * are known. A closed shadow root costs more than a bounce: its stops cannot be
 * listed from outside, and DESIGN.md says what Tab skips because of it.
 * Focus in a closed shadow root or an `iframe` that the step blocks is taken
 * off only once the step's words are up and only where they bring a stop to
 * hand it to, as DESIGN.md says under **The ring focus cannot leave**.
 */
export class FocusRing {
  /**
   * The two ends of the document, made focusable so that leaving is something
   * this hears about.
   *
   * A `focusin` fires for focus landing somewhere. Tab off the end of the last
   * element in the document lands nowhere: focus goes to the browser's own
   * chrome, and the page is told nothing.
   *
   * A backstop rather than the usual path. {@link onKeyDown} steps over the gap
   * between two segments before the browser acts, so an ordinary Tab never
   * reaches either of these. What reaches them is a page whose tab order is not
   * what this assumed, and then the ring closes a key later instead of never.
   *
   * Zero-area, and focus never rests on either.
   */
  private readonly before = FocusRing.sentinel()
  private readonly after = FocusRing.sentinel()
  private segments: Segment[] = []
  /** Which segment focus was last seen in, or `-1` for nowhere. */
  private at = -1
  /** Which way the last Tab went, so a redirect lands on the right end. */
  private backward = false
  /**
   * One bounce per turn.
   *
   * A redirect focuses something, which fires another `focusin`. That one is
   * inside the ring and stops here. A host that moves focus back out again in
   * the same turn would otherwise be answered for ever.
   */
  private bouncing = false
  private owed = false
  /**
   * Whether focus was last seen inside the ring. Kept across {@link set}, so a
   * next control hidden for a morph still counts once the ring is replaced.
   */
  private inside = false
  /** The home of the settle that is queued, or `undefined` while none is. */
  private settling: readonly Element[] | undefined
  private readonly origin = focusNow([]).el

  constructor() {
    document.addEventListener('keydown', this.onKeyDown, true)
    document.addEventListener('focusin', this.onFocusIn, true)
  }

  private static sentinel(): HTMLElement {
    const el = document.createElement('div')
    el.className = 'leko-edge'
    el.tabIndex = 0
    el.setAttribute('aria-hidden', 'true')
    Object.assign(el.style, { position: 'fixed', width: '0', height: '0', outline: 'none' })
    return el
  }

  /**
   * The ring, in whatever order it is handed over.
   *
   * Every segment with a root is kept, including one with nothing to focus in
   * it right now. Its stops are read from the page at each redirect rather than
   * here, so a control the application enables after the step is drawn is
   * reached.
   *
   * **They are sorted into shadow-including tree order** by their first roots,
   * across shadow boundaries, which is the order Tab takes them. The top layer
   * changes what paints over what and nothing about sequential focus
   * navigation, so a popover is still reached where it sits in the tree
   * (`spike/tab-order-in-the-top-layer/`). A ring that disagreed with the
   * browser would answer a step out of it by sending focus to a segment Tab had
   * just come from, and the two would trade the same pair for ever.
   *
   * `home` is where owed focus goes, as candidate roots in order of
   * preference: the first stop of the first one that has one. The last `set`
   * of a turn is the one whose home counts. None leaves a debt standing.
   */
  set(ring: readonly (readonly Element[])[], home: readonly Element[] = []): void {
    this.segments = ring
      .filter((roots) => roots.length > 0)
      .map((roots) => ({ roots }))
      .toSorted((a, b) => treeOrder(a.roots[0]!, b.roots[0]!))
    // The tour moved, so where focus was last is about a ring that is gone.
    this.at = -1
    // A microtask later, so the application's focus handlers run outside the
    // draw: DESIGN.md, **The ring focus cannot leave**.
    if (this.settling === undefined) queueMicrotask(this.settle)
    this.settling = home
    if (this.segments.length === 0) {
      this.before.remove()
      this.after.remove()
      return
    }
    // Moved rather than inserted once. Leko's own chrome is appended to the end
    // of the body as it is made, so a sentinel put there before the message
    // existed would no longer be the last thing in the document.
    document.body.prepend(this.before)
    document.body.append(this.after)
  }

  /**
   * Take focus off what the ring cannot hold, and pay a debt to the home.
   *
   * The blur runs the application's handlers, so this stops after it when one
   * of them destroyed the ring or drew another step, whose own settle judges.
   *
   * Focus still outside after the blur is paid all the same, because `blur()`
   * does not always move it: DESIGN.md, **The ring focus cannot leave**.
   */
  private readonly settle = (): void => {
    const home = this.settling
    this.settling = undefined
    if (!home) return
    const now = focusNow(this.segments)
    const verdict = debt(now.place, this.owed, this.inside)
    this.owed = verdict.owed
    if (verdict.blur) now.el?.blur()
    if (this.segments.length === 0 || this.settling !== undefined) return
    if (!this.owed || home.length === 0) return
    this.owed = false
    if (focusNow(this.segments).place === 'ring') return
    home
      .map((candidate) => ends([candidate])?.first)
      .find((stop) => stop !== undefined)
      ?.focus()
  }

  /**
   * Step over the gap between two segments, so focus never lands in it.
   *
   * The net below is a net: it hears about focus that has already arrived
   * somewhere, and moving it on from there means it arrived. A blocked field
   * would be focused for the length of a turn and announced for it. Tab from
   * the edge of a segment is the one case where the whole answer is known
   * before the browser acts, so it is taken here instead. The edge, and the
   * stop on the other side of the gap, are read from the page at the key press.
   *
   * **Only at an edge.** Inside a segment this does nothing at all, and the
   * browser walks the stops it always walked. That is what keeps this file from
   * having to know the tab order of anything.
   */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab') return
    this.backward = event.shiftKey
    if (this.segments.length === 0) return
    const here = holder(this.segments, event.composedPath())
    const segment = this.segments[here]
    if (!segment) return
    const own = ends(segment.roots)
    const el = active()
    // A segment of one is both its own edges, and leaves in either direction.
    if (!own || el !== (this.backward ? own.first : own.last)) return
    const found = this.segments.map((s) => ends(s.roots))
    const to = found[neighbour(found.map(Boolean), here, this.backward)]
    if (!to) return
    event.preventDefault()
    ;(this.backward ? to.last : to.first).focus()
  }

  /**
   * `composedPath` rather than `event.target`, because `focusin` retargets at a
   * shadow boundary and a target inside a shadow root arrives as its host. The
   * path is the composed ancestor chain, so a segment root anywhere above the
   * focused node is in it whichever side of a boundary each of them is on.
   */
  private readonly onFocusIn = (event: FocusEvent): void => {
    this.owed = false
    if (this.segments.length === 0) return
    const here = holder(this.segments, event.composedPath())
    this.inside = here !== -1
    if (here !== -1) {
      this.at = here
      return
    }
    if (this.bouncing) return
    this.bouncing = true
    queueMicrotask(() => {
      this.bouncing = false
    })
    const found = this.segments.map((s) => ends(s.roots))
    const to = found[neighbour(found.map(Boolean), this.at, this.backward)]
    if (!to) return
    // The end focus was heading towards. Going forward it is the start of the
    // next segment, and going backward it is the end of the one before.
    ;(this.backward ? to.last : to.first).focus()
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown, true)
    document.removeEventListener('focusin', this.onFocusIn, true)
    this.before.remove()
    this.after.remove()
    this.segments = []
    this.at = -1
    this.settling = undefined
    this.owed = false
    this.inside = false
    queueMicrotask(() =>
      giveBackTo(this.origin, focusNow([]).place)?.focus({ preventScroll: true }),
    )
  }
}

# Which order does Tab take across a shadow boundary?

The ring focus cannot leave catches focus at the two ends of each segment, and
`ends()` in `packages/spotlight/src/focus.ts` finds those ends by asking a
segment for its first and last stop. A segment can hold a web component, and
its stops can sit inside a shadow root. **The question is the order Tab takes
through a shadow root**, so that a walk into one finds the same first and last
stop the browser does, and what a script outside a closed root can see of focus
inside it.

```bash
open index.html          # including Safari's answer
node run.mjs             # Playwright's Chromium, Firefox and WebKit
node run.mjs chrome      # the real installed Chrome
```

Five fixtures, each a row with a light-DOM button before it and one after it,
and shadow roots the page builds itself between the two:

1. A host with `tabindex="0"` and an open shadow root of two buttons.
2. Two hosts with `delegatesFocus: true`, the first with no `tabindex` and the
   second with `tabindex="0"`, each holding two buttons.
3. A host whose shadow is a button, `<slot name="b">`, a button,
   `<slot name="a">`, a button, with light-DOM children `a` then `b`, so that
   flat-tree order and shadow-including tree order differ.
4. A host whose open shadow root holds a button, a second host with an open
   shadow root of two buttons, and a button.
5. A host with a closed shadow root of two buttons.

For each fixture the page computes both candidate orders from the trees it
built and names the one Tab took. Where the two agree it says so, and does not
claim to tell them apart. The order is judged up to `after`, and where `before`
was not focused on the way there it is taken as the start, because WebKit does
not focus a button on a click: a hand run that clicks `1 before` starts Tab
just after it, and reaches `1 before` itself only when Tab comes round the page
again. A stop reached ahead of a `before` that was focused still makes the
verdict `neither`.

## Seen on

| | Chrome 158.0.0.0 | Safari (by hand) | Chromium 159.0.8154.6 (Playwright) | Firefox 159.0 (Playwright) | WebKit 605.1.15 (Playwright) |
| --- | --- | --- | --- | --- | --- |
| 1. focusable host | both (they agree here) | not opened | both (they agree here) | both (they agree here) | both (they agree here) |
| 2. delegatesFocus hosts, buttons | both (they agree here) | not opened | both (they agree here) | both (they agree here) | both (they agree here) |
| 2. `2 host a` is a stop | no (matches `[tabindex]`: false) | not opened | no (matches `[tabindex]`: false) | no (matches `[tabindex]`: false) | no (matches `[tabindex]`: false) |
| 2. `2 host b` is a stop | no (matches `[tabindex]`: true) | not opened | no (matches `[tabindex]`: true) | no (matches `[tabindex]`: true) | no (matches `[tabindex]`: true) |
| 3. slotted children | flat tree | not opened | flat tree | flat tree | flat tree |
| 4. nested shadow roots | both (they agree here) | not opened | both (they agree here) | both (they agree here) | both (they agree here) |
| 5. closed shadow root | both (they agree here) | not opened | both (they agree here) | both (they agree here) | both (they agree here) |
| 5. `host.shadowRoot` | `null` | not opened | `null` | `null` | `null` |
| 5. `document.activeElement` | the host | not opened | the host | the host | the host |
| 5. `composedPath()[0]` | the host | not opened | the host | the host | the host |

macOS, 2026-11-30, through `run.mjs`.

**Safari was not opened.** No hand run in Safari was made when this page was
added, so every WebKit answer above is Playwright's WebKit, which is not
Safari, per [`spike/README.md`](../README.md). To add the column, turn
*Keyboard navigation* on in the macOS settings, open `index.html` in Safari,
click `1 before` and hold Tab until every row has a verdict.

Firefox and Safari on macOS only tab to buttons when *Keyboard navigation* is on
in the system settings. Playwright's Firefox has it on. Playwright's WebKit
follows the setting: with it off, `node run.mjs webkit` stops at the first
button. A hand run in a browser
that does not will stop at the first button, and `run.mjs` refuses to print a
verdict in that case rather than reporting an order it never saw.

## What it settled

What was seen, in the engines above, and no more:

- **A host with `tabindex="0"` is a stop of its own, before its shadow.** Tab
  lands on the host, then on the buttons in its shadow root, then leaves.
- **A `delegatesFocus` host is never a stop**, with or without `tabindex="0"`.
  Tab goes straight to its first shadow button. The second host matches
  `[tabindex]:not([tabindex="-1"])`, the selector `ends()` asks of a stop, and
  is still not one.
- **Slotted children are reached in flat-tree order**: where the slot is, not
  where the child is in the light DOM. Shadow-including tree order is wrong
  here.
- **A nested shadow root is walked in place**, between the buttons around its
  host.
- **Tab enters a closed shadow root in place**, the same as an open one. A
  script outside it cannot list what is inside: `host.shadowRoot` is `null`,
  and while focus is on a button inside, `document.activeElement` and the first
  entry of `composedPath()` on a capturing `focusin` on the document are both
  the host.

No engine measured here disagreed with another.

## Why it matters

A ring that catches focus only at its two ends needs those ends right. A first
or last stop inside a shadow root that a walk misses, or puts in the wrong
place, is a stop the ring does not know is an end: Tab leaves the segment from
it, and nothing redirects it. So a walk over a segment's roots has to take the
order this page saw: a focusable host before its shadow, a `delegatesFocus` host
skipped in favour of its shadow, a slot replaced by what is assigned to it, and
a closed root left as a limit, because its stops are reached by Tab and cannot
be listed from outside.

## Revisiting

If an engine starts treating a `delegatesFocus` host with `tabindex` as a stop
of its own, or takes slotted content in light-DOM order, a walk written from
this page finds an end the browser does not, and the ring redirects where it
should not. This page is the check.

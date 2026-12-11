import type { LekoStory } from '@annetaan/leko'

import { at, type Case, html } from '../case.js'

// A panel laid out right to left, wider than its port, so what does not fit
// lies to its left and its offset across runs below zero — DESIGN.md, **A
// right-to-left surface scrolls from its right edge, and its layers are pinned
// there**. Every step is to be scrolled sideways both ways, because the part
// scrolled into is exactly what went undimmed and unblocked before.
//
// A case mounts into the sandbox's own left-to-right page, so the panel is the
// right-to-left surface here; a right-to-left document is held by the tests in
// `packages/leko/src/leko.test.ts`.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const cell = (row: number, column: number): string => {
  if (row === 2 && column === 3) return '<td><button type="button" data-near>Approve</button></td>'
  if (row === 14 && column === 11) return '<td><button type="button" data-far>Reopen</button></td>'
  return `<td>${((row * 7 + column * 13) % 90) + 10}</td>`
}

const rows = Array.from(
  { length: 24 },
  (_, row) =>
    `<tr><th>Team ${row + 1}</th>${MONTHS.map((_month, column) => cell(row, column)).join('')}</tr>`,
).join('')

// #region The story
const port = (): HTMLElement => at('.rtl-case [data-port]')

const story = {
  id: 'right-to-left',
  // The panel starts part of the way across, so there is something to its
  // right and something to its left from the first step, however the last run
  // left it.
  onEnter() {
    const el = port()
    el.scrollTo({ left: -(el.scrollWidth - el.clientWidth) / 3, top: 0, behavior: 'instant' })
  },
  steps: [
    {
      id: 'scrolled-across',
      target: { elements: '[data-near]', interactive: true },
      message:
        'This panel reads right to left and has been scrolled part of the ' +
        'way across. Scroll it sideways both ways and down: everything you ' +
        'scroll into is dimmed, nothing but this button can be pressed, and ' +
        'the hole stays on it. Press Approve.',
    },
    {
      id: 'far-left',
      target: { elements: '[data-far]', interactive: true },
      scroll: true,
      message:
        'This one was off to the left and below. The step scrolled the panel ' +
        'left and down to bring it to the middle, rather than back to the ' +
        'start. Press Reopen.',
    },
    {
      id: 'pinned-head',
      target: { elements: '[data-freeze]', interactive: true },
      // Back to the start, where the button's column is, and down far enough
      // that the head is held against the top of the panel, so its hole is
      // glued to the panel's scrollport.
      onEnter() {
        port().scrollTo({ left: 0, top: 200, behavior: 'instant' })
      },
      message:
        'The head is pinned to the top of the panel, so this hole is held on ' +
        'the panel’s scrollport. Scroll the panel down and up, and sideways ' +
        'from one end to the other: the hole stays on the button and the ' +
        'whole panel stays dimmed. Press Freeze.',
    },
  ],
} satisfies LekoStory
// #endregion

export const rightToLeft: Case = {
  id: 'right-to-left',
  title: 'A panel that reads right to left',
  proves:
    'A right-to-left panel scrolls from its right edge, so its layers are ' +
    'pinned there: the dimming and the blocking reach every part it is ' +
    'scrolled into, a step that scrolls reaches a target to its left, and a ' +
    'head pinned inside it keeps its hole at every offset.',

  mount(root) {
    const page = html(`
      <div class="panel rtl-case">
        <h2>Monthly approvals</h2>
        <p class="hint">
          The sheet reads right to left, so the months after the first few are
          to the left of the panel. Scroll it sideways and down.
        </p>
        <div class="rtl-port" dir="rtl" data-port>
          <table class="rtl-sheet">
            <thead>
              <tr class="rtl-head">
                <th><button type="button" data-freeze>Freeze</button></th>
                ${MONTHS.map((month) => `<th>${month}</th>`).join('')}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `)
    const freeze = page.querySelector('[data-freeze]')!
    freeze.addEventListener('click', () => {
      freeze.textContent = freeze.textContent === 'Freeze' ? 'Unfreeze' : 'Freeze'
    })
    root.append(page)
    return () => page.remove()
  },

  stories: [story],
}

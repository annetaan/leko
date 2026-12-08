import type { LekoStory } from '@annetaan/leko'

import { type Case, html } from '../case.js'

const story = {
  id: 'under-forced-colors',
  steps: [
    {
      id: 'quantity',
      target: [{ elements: '[data-field]', interactive: true }, '[data-total]'],
      message: 'Change the quantity here. The total beside it is shown, not opened.',
    },
    {
      id: 'total',
      target: '[data-total]',
      message: 'And the total on its own.',
    },
  ],
} satisfies LekoStory

export const underForcedColors: Case = {
  id: 'under-forced-colors',
  title: 'Under forced colors',
  proves:
    'Under forced colors the scrim still dims, every hole has an edge, and the ' +
    'message, its next control and the way out each stand apart from the page, ' +
    'with no stylesheet of Leko’s loaded.',

  mount(root) {
    const panel = html(`
      <div class="panel">
        <h2>Order #512</h2>
        <label>Quantity<input data-field type="number" min="1" value="3" /></label>
        <div class="summary" data-total>
          <span class="summary-label">Total</span>
          <strong class="summary-value">¥4,500</strong>
        </div>
        <p class="hint">
          Turn forced colors on before starting the story: in Chrome, DevTools,
          Rendering, Emulate CSS media feature <code>forced-colors: active</code>;
          or a contrast theme on Windows.
        </p>
      </div>
    `)
    root.append(panel)
    return () => panel.remove()
  },

  stories: [story],
}

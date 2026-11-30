import type { LekoStory } from '@annetaan/leko'

import { type Case, html } from '../case.js'

// #region The story
const story = {
  id: 'from-the-keyboard',
  steps: [
    {
      id: 'heading',
      target: '[data-note-heading]',
      message:
        'Started from the keyboard, focus is on Next. Press Enter to go on, ' +
        'or Escape to end the tour instead.',
    },
    {
      id: 'form',
      target: '[data-note-form]',
      message: 'Enter on Next went on, and focus is on this Next now. Press Enter again.',
    },
    {
      id: 'write',
      target: { elements: '[data-note-form]', interactive: true },
      message:
        'Write a note. Save is enabled once there is one, and Tab reaches it ' +
        'although it was disabled when this step was drawn. Escape in the ' +
        'field is the page’s and the tour stays; Escape on the way out ends it.',
      awaits: 'changes-saved',
    },
    {
      id: 'done',
      target: '[data-note-heading]',
      message:
        'Saved. Press Enter or Escape to end the tour, and focus goes back to ' +
        'the button that started it either way.',
    },
  ],
} satisfies LekoStory
// #endregion

export const fromTheKeyboard: Case = {
  id: 'from-the-keyboard',
  title: 'From the keyboard',
  proves:
    'A tour started from the keyboard lands on the step’s next control, and so ' +
    'does every Next. A control the application enables after the step is ' +
    'drawn is reached with Tab. When the tour ends, by the last Next or by ' +
    'the way out, focus is back on the button that started it. Escape on ' +
    'Leko’s own controls ends the tour, and Escape in the opened field does not.',

  mount(root, leko) {
    const panel = html(`
      <div class="panel">
        <h2 data-note-heading>Notes</h2>
        <form data-note-form>
          <label>Note <input type="text" data-note-field /></label>
          <button type="button" data-note-save disabled>Save</button>
        </form>
      </div>
    `)
    const form = panel.querySelector<HTMLFormElement>('[data-note-form]')!
    const field = panel.querySelector<HTMLInputElement>('[data-note-field]')!
    const save = panel.querySelector<HTMLButtonElement>('[data-note-save]')!

    form.addEventListener('submit', (event) => {
      event.preventDefault()
    })

    // #region What the page reports
    field.addEventListener('input', () => {
      save.disabled = field.value.trim() === ''
    })
    save.addEventListener('click', () => {
      leko.reached('changes-saved')
    })
    // #endregion

    root.append(panel)
    return () => panel.remove()
  },

  stories: [story],
}

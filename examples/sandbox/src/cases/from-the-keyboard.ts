import type { LekoStory } from '@annetaan/leko'

import { type Case, html } from '../case.js'

// #region The story
const story = {
  id: 'from-the-keyboard',
  steps: [
    {
      id: 'write',
      target: { elements: '[data-note-form]', interactive: true },
      message:
        'Write a note. Save is enabled once there is one, and Tab reaches it ' +
        'although it was disabled when this step was drawn.',
      awaits: 'changes-saved',
    },
  ],
} satisfies LekoStory
// #endregion

export const fromTheKeyboard: Case = {
  id: 'from-the-keyboard',
  title: 'From the keyboard',
  proves: 'A control the application enables after the step is drawn is reached with Tab.',

  mount(root, leko) {
    const panel = html(`
      <div class="panel">
        <h2>Notes</h2>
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

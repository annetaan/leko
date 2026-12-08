import { afterEach, expect, test } from 'vitest'
import { commands } from 'vitest/browser'

import { Close } from './close.js'

const closes: Close[] = []

afterEach(async () => {
  for (const close of closes.splice(0)) close.destroy()
  await commands.forcedColors(false)
})

function placed(render?: ConstructorParameters<typeof Close>[2]): Close {
  const close = new Close(() => {}, 'End tour', render)
  closes.push(close)
  close.place([])
  return close
}

const control = (close: Close): HTMLElement =>
  close.element.querySelector<HTMLElement>('.leko-close-control')!

test('the way-out control carries a transparent border', () => {
  const style = getComputedStyle(control(placed()))
  expect(style.borderTopWidth).toBe('1px')
  expect(style.borderTopColor).toBe('rgba(0, 0, 0, 0)')
})

test('under forced colors the way-out control is edged', async (ctx) => {
  if (!(await commands.forcedColors(true))) {
    ctx.skip('this engine repaints nothing under forced colors')
  }
  expect(getComputedStyle(control(placed())).borderTopColor).not.toBe('rgba(0, 0, 0, 0)')
})

test("a host's own way out is framed by nothing of Leko's", async (ctx) => {
  if (!(await commands.forcedColors(true))) {
    ctx.skip('this engine repaints nothing under forced colors')
  }
  const close = placed((root) => {
    root.append(document.createElement('button'))
  })
  expect(getComputedStyle(close.element).borderTopWidth).toBe('0px')
})

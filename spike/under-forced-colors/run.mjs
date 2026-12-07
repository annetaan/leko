// Opens the page in each engine, in normal colours and then under emulated
// forced colors, hands it a screenshot of itself, and prints what it said.
//
//   node run.mjs             # Playwright's Chromium, Firefox and WebKit
//   node run.mjs chrome      # the real installed Chrome
//   node run.mjs webkit      # one engine on its own
//
// The page judges itself. A page cannot read its own pixels, so this script
// takes the screenshot and the page decodes it on a canvas; the script only
// switches the emulation and asks in more than one engine. Playwright's
// emulation is not a Windows contrast theme; for one, open the page under it.

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium, firefox, webkit } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const url = `file://${join(here, 'index.html')}`

const engines = {
  chromium: { label: 'Chromium', launch: () => chromium.launch() },
  firefox: { label: 'Firefox', launch: () => firefox.launch() },
  webkit: { label: 'WebKit', launch: () => webkit.launch() },
  chrome: { label: 'Chrome', launch: () => chromium.launch({ channel: 'chrome' }) },
}

const asked = process.argv[2]
if (asked && !engines[asked]) {
  console.error(`unknown engine "${asked}" — one of ${Object.keys(engines).join(', ')}`)
  process.exit(2)
}
const chosen = asked ? [asked] : ['chromium', 'firefox', 'webkit']

for (const key of chosen) {
  const engine = engines[key]
  const browser = await engine.launch()
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  })
  page.on('pageerror', (e) => console.error('  page error:', e.message))
  await page.goto(url)
  console.log(`\n${engine.label} ${browser.version()}`)
  for (const forcedColors of ['none', 'active']) {
    await page.emulateMedia({ forcedColors })
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    const shot = await page.screenshot()
    const read = await page.evaluate(
      (dataUrl) => window.spikeUnderForcedColors.read(dataUrl),
      `data:image/png;base64,${shot.toString('base64')}`,
    )
    console.log(`  forcedColors: '${forcedColors}' — ${read.ua}`)
    for (const line of read.lines) console.log(`    ${line}`)
  }
  await browser.close()
}

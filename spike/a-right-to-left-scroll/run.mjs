// Reads the page's own answers off each engine and prints them.
//
//   node run.mjs             # Playwright's Chromium, Firefox and WebKit
//   node run.mjs chrome      # the real installed Chrome
//   node run.mjs webkit      # one engine on its own
//
// The page judges itself: each question is asked of documents of its own, in
// frames, and the first four and the seventh are marked against what Leko
// relies on. This script only asks it in more than one engine, and exits
// non-zero where one of those does not hold. Playwright's WebKit is a WebKit build rather than
// Safari; for Safari, open the page.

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

const questions = {
  range: '1. the range across is [-limit, 0]',
  body: "2. the body's direction turns the document",
  pinned: '3. a layer pinned right sits on the scrollable area and adds nothing',
  glued: '4. the held child with top and right insets is on the padding box',
  reversed: '5. what else reverses a scroller',
  gutter: '6. a window-wide layer on a page with a classic scrollbar',
  port: "7. a panel's port begins where Leko reads it",
}

let failed = false
for (const key of chosen) {
  const engine = engines[key]
  const browser = await engine.launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.error('  page error:', e.message))
  await page.goto(url)
  const verdict = await page.evaluate(() => window.spikeRightToLeft.measure())
  const ua = await page.evaluate(() => navigator.userAgent)
  await browser.close()

  console.log(`\n${engine.label} — ${ua}`)
  for (const [name, question] of Object.entries(questions)) {
    const { holds, says } = verdict[name]
    const mark = holds === undefined ? '' : holds ? ' — holds' : ' — DOES NOT HOLD'
    if (holds === false) failed = true
    console.log(`  ${question}${mark}\n      ${says}`)
  }
}
process.exitCode = failed ? 1 : 0

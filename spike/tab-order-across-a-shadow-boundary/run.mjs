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

async function measure(engine) {
  const browser = await engine.launch()
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } })
  page.on('pageerror', (e) => console.error('  page error:', e.message))
  await page.goto(url)

  const fixtures = await page.evaluate(() => window.spikeTabOrderShadow.fixtures())
  const measured = []
  for (const fixture of fixtures) {
    await page.evaluate(() => window.spikeTabOrderShadow.reset())
    await page.locator(`#${fixture.before}`).focus()
    for (let i = 0; i < fixture.presses; i += 1) await page.keyboard.press('Tab')
    const seen = await page.evaluate((id) => window.spikeTabOrderShadow.seen(id), fixture.id)
    const verdict = await page.evaluate((id) => window.spikeTabOrderShadow.verdict(id), fixture.id)
    const hosts = await page.evaluate(() => window.spikeTabOrderShadow.hosts())
    const outside = await page.evaluate(() => window.spikeTabOrderShadow.outside())
    measured.push({ ...fixture, seen, verdict, hosts, outside })
  }
  const ua = await page.evaluate(() => navigator.userAgent)
  await browser.close()
  return { measured, ua }
}

const results = []
for (const key of chosen) {
  const engine = engines[key]
  const { measured, ua } = await measure(engine)
  results.push({ label: engine.label, measured })
  console.log(`\n${engine.label} — ${ua}`)
  for (const f of measured) {
    console.log(`  fixture ${f.id}`)
    console.log(`    flat: ${f.flat.join(' → ')}`)
    console.log(`    tree: ${f.tree.join(' → ')}`)
    console.log(`    tab:  ${f.seen.join(' → ')}`)
    console.log(`    ${f.verdict}`)
    if (f.id === 2) {
      for (const h of f.hosts) {
        console.log(
          `    ${h.host}: ${h.stop ? 'a stop' : 'not a stop'}, matches [tabindex]: ${h.matchesTabindex}`,
        )
      }
    }
    if (f.id === 5 && f.outside) {
      console.log(`    host.shadowRoot: ${f.outside.shadowRoot}`)
      console.log(`    document.activeElement: ${f.outside.activeElement}`)
      console.log(`    composedPath()[0]: ${f.outside.composedPath0}`)
    }
  }
}

const stuck = results.filter((r) => r.measured.some((f) => f.seen.length <= 1))
if (stuck.length > 0) {
  console.error(
    `\ntab never left the first button in: ${stuck.map((r) => r.label).join(', ')}` +
      ' — check the system keyboard-navigation setting before reading anything above',
  )
  process.exit(1)
}

const fixture = (r, id) => r.measured.find((f) => f.id === id)
const rows = [
  ['1. focusable host', (r) => fixture(r, 1).verdict],
  ['2. delegatesFocus hosts, buttons', (r) => fixture(r, 2).verdict],
  ...[0, 1].map((i) => [
    `2. ${results[0].measured[1].hosts[i].host} is a stop`,
    (r) => {
      const h = fixture(r, 2).hosts[i]
      return `${h.stop ? 'yes' : 'no'} (matches [tabindex]: ${h.matchesTabindex})`
    },
  ]),
  ['3. slotted children', (r) => fixture(r, 3).verdict],
  ['4. nested shadow roots', (r) => fixture(r, 4).verdict],
  ['5. closed shadow root', (r) => fixture(r, 5).verdict],
  ['5. host.shadowRoot', (r) => fixture(r, 5).outside?.shadowRoot ?? 'not seen'],
  ['5. document.activeElement', (r) => fixture(r, 5).outside?.activeElement ?? 'not seen'],
  ['5. composedPath()[0]', (r) => fixture(r, 5).outside?.composedPath0 ?? 'not seen'],
]

console.log('')
console.log(`| | ${results.map((r) => r.label).join(' | ')} |`)
console.log(`| --- |${results.map(() => ' --- |').join('')}`)
for (const [name, cell] of rows) {
  console.log(`| ${name} | ${results.map(cell).join(' | ')} |`)
}
console.log('')

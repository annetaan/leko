import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium, firefox, webkit } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const url = `file://${join(here, 'index.html')}`
const loads = 4
const once = ['1', '2', '3', '4', '5', '6', '7']
const pairs = ['8a', '8b', '8c', '8d']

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

let errors = 0

async function load(browser) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } })
  page.on('pageerror', (e) => {
    errors += 1
    console.error('  page error:', e.message)
  })
  await page.goto(url)
  const rows = await page.evaluate(() => window.spikeWhereFocus.done)
  const ua = await page.evaluate(() => navigator.userAgent)
  await page.close()
  return { rows, ua }
}

async function measure(engine) {
  const browser = await engine.launch()
  const runs = []
  for (let i = 0; i < loads; i += 1) runs.push(await load(browser))
  await browser.close()
  return { ua: runs[0].ua, runs: runs.map((r) => r.rows) }
}

const row = (rows, id) => rows.find((r) => r.id === id)

const results = []
for (const key of chosen) {
  const engine = engines[key]
  const { ua, runs } = await measure(engine)
  results.push({ label: engine.label, runs })
  console.log(`\n${engine.label} — ${ua}`)
  for (const id of once) {
    const r = row(runs[0], id)
    console.log(r ? `  ${id}. ${r.name}: ${r.read} — ${r.verdict}` : `  ${id}. missing`)
  }
  for (const id of pairs) {
    runs.forEach((rows, i) => {
      const r = row(rows, id)
      console.log(
        r
          ? `  ${id} load ${i + 1}: ${r.name}: ${r.read} — ${r.verdict}`
          : `  ${id} load ${i + 1}: missing`,
      )
    })
  }
}

const missing = results.filter(
  (r) =>
    once.some((id) => !row(r.runs[0], id)) ||
    r.runs.some((rows) => pairs.some((id) => !row(rows, id))),
)

const cell = (id) => (r) => {
  if (pairs.includes(id)) return r.runs.map((rows) => row(rows, id)?.seen ?? 'missing').join(', ')
  const found = row(r.runs[0], id)
  return found?.read ?? 'missing'
}

console.log('')
console.log(`| | ${results.map((r) => r.label).join(' | ')} |`)
console.log(`| --- |${results.map(() => ' --- |').join('')}`)
for (const id of [...once, ...pairs]) {
  const named = row(results[0].runs[0], id)?.name ?? ''
  console.log(`| ${id}. ${named} | ${results.map(cell(id)).join(' | ')} |`)
}
console.log('')

if (errors > 0 || missing.length > 0) {
  console.error(
    `\n${errors} page error(s); rows missing in: ${missing.map((r) => r.label).join(', ') || 'none'}`,
  )
  process.exit(1)
}

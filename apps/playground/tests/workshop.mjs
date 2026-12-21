// Run against a local web build only. No user traffic, compiler slots or network calls.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:3000')
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname))
const path =
  process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath: path, args: ['--renderer-process-limit=12'] })
const tabs = []
const errors = []
let requests = 0
const total = 100
const scenarios = [
  ['counter', 'Increment', '1'],
  ['token', 'Claim', '10'],
  ['poll', 'Vote yes', '100'],
  ['calculator', 'Multiply', '42'],
]
try {
  const context = await browser.newContext({ viewport: { width: 1090, height: 690 } })
  context.setDefaultTimeout(60000)
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== base.origin || url.pathname.startsWith('/api/')) {
      requests++
      return route.abort()
    }
    return route.continue()
  })
  // Open all pages, then dispatch the first click to all the ready editors together.
  for (let offset = 0; offset < total; offset += 10) {
    tabs.push(
      ...(await Promise.all(
        Array.from({ length: 10 }, async (_, j) => {
          const [example, label, value] = scenarios[(offset + j) % 4]
          const page = await context.newPage()
          page.on('pageerror', (e) => errors.push(e.message))
          const button = (name) => page.getByRole('button', { name, exact: true })
          await page.goto(base + '?example=' + example)
          await button('Try in browser').waitFor()
          return { page, button, example, label, value }
        }),
      )),
    )
  }
  console.log(tabs.length, 'editors open')
  const started = performance.now()
  await Promise.all(
    tabs.map(async ({ page, button }) => {
      await button('Try in browser').click()
      await page.waitForFunction(() => document.querySelector('output')?.textContent === '0')
    }),
  )
  console.log(
    tabs.length,
    'simultaneous WASM previews initialized in',
    Math.round(performance.now() - started),
    'ms',
  )
  await Promise.all(
    tabs.map(async ({ page, button, label, example, value }) => {
      await button(label).click()
      if (example === 'calculator') {
        await page.locator('input').first().fill('6')
        await page.locator('input').last().fill('7')
        await button('Execute').click()
      }
      await page.waitForFunction((n) => document.querySelector('output')?.textContent === n, value)
    }),
  )
  await tabs[0].button('Increment').click()
  await tabs[0].page.waitForFunction(() => document.querySelector('output')?.textContent === '2')
  const values = await Promise.all(tabs.map(({ page }) => page.locator('output').innerText()))
  assert.deepEqual(
    values,
    tabs.map((tab, i) => (i === 0 ? '2' : tab.value)),
  )
  assert.deepEqual(errors, [])
  assert.equal(requests, 0)
  console.log('100 distinct preview states passed, 25 per contract, no API requests or page errors')
} catch (e) {
  console.log('Errors:', errors.slice(0, 3), 'Disallowed requests:', requests)
  if (tabs[0]) console.log((await tabs[0].page.locator('body').innerText()).slice(-680))
  throw e
} finally {
  await browser.close()
}

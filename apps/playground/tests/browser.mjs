// Exercise the built app against a real server, compiler, and Labcoat Network.
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const url = process.env.BASE_URL || 'http://127.0.0.1:3000'
const chromiumPath =
  process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({
  executablePath: chromiumPath,
  proxy:
    url.startsWith('https:') && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
})
const starter = await readFile('project/contracts/counter/src/lib.rs', 'utf8')
const page = await browser.newPage({ viewport: { width: 1366, height: 820 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (msg) => {
  if (msg.type() === 'error' && !msg.text().includes('422')) errors.push(msg.text())
})
page.setDefaultTimeout(35000)
const button = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
async function ready(n) {
  await page.getByText('Deployed', { exact: true }).waitFor()
  await page.waitForFunction((n) => document.querySelector('output')?.textContent === String(n), n)
}
async function replace(text) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(text)
}
async function artifact(label) {
  await click('Export')
  const file = page.waitForEvent('download')
  await click(label)
  return readFile(await (await file).path())
}
try {
  await page.goto(url)
  await button('Run').waitFor()
  if (await button('Run contract').isVisible()) await click('Run')
  await ready(0)
  const gutter = await page
    .locator('.cm-lineNumbers .cm-gutterElement')
    .filter({ hasText: /^1$/ })
    .first()
    .boundingBox()
  const line = await page.locator('.cm-line').first().boundingBox()
  assert.ok(Math.abs(gutter.y - line.y) < 3, 'Editor gutter matches Rust lines')
  await page.screenshot({ path: '.lab/desktop.png' })
  const wasm = await artifact('WebAssembly (.wasm)')
  assert.ok(WebAssembly.validate(wasm))
  const abi = JSON.parse(await artifact('Contract ABI (.json)'))
  assert.deepEqual(
    abi.methods.map((m) => m.name),
    ['initialize', 'increment', 'decrement', 'reset', 'get_count'],
  )
  console.log(
    'Compiled, deployed, fetched ABI and downloaded valid WASM',
    createHash('sha256').update(wasm).digest('hex'),
  )
  await click('Increment')
  await ready(1)
  await click('Increment')
  await ready(2)
  await click('Decrement')
  await ready(1)
  await page.reload()
  await ready(1)
  await click('Refresh count')
  await page.getByText('get_count → 1').waitFor()
  await page.locator('.transaction').first().click()
  await page
    .locator('dialog pre')
    .getByText(/fuel_used/)
    .waitFor()
  await click('Close')
  await click('Reset')
  await ready(0)
  console.log('Increment, decrement, persisted reads, trace and reset passed')
  const invalid = starter.replace('STEP: u128 = 1', 'STEP: u128 = "oops"')
  await replace(invalid)
  assert.ok(await button('Increment').isDisabled())
  await click('Run')
  await page.locator('.issue').first().waitFor()
  assert.match(await page.locator('.issue').first().innerText(), /lib.rs:12.*mismatched types/s)
  await page.locator('.issue').first().click()
  await page.locator('.cursor').filter({ hasText: 'Ln 12' }).waitFor()
  await page.screenshot({ path: '.lab/error.png' })
  const edited = starter.replace('STEP: u128 = 1', 'STEP: u128 = 7')
  await replace(edited)
  const zip = unzipSync(await artifact('Labcoat project (.zip)'))
  assert.equal(Buffer.from(zip['contracts/counter/src/lib.rs']).toString(), edited)
  assert.ok(zip['Cargo.lock'] && zip['deploy.rs'])
  assert.ok(!Object.keys(zip).some((path) => /wallet|\.env|labcoat.lock/.test(path)))
  await page.keyboard.press('Control+Enter')
  await ready(0)
  await click('Increment')
  await ready(7)
  await page.screenshot({ path: '.lab/edited.png' })
  assert.notDeepEqual(wasm, await artifact('WebAssembly (.wasm)'))
  await click('ABI')
  assert.match(await page.locator('.abi pre').innerText(), /get_count/)
  await click('Interact')
  console.log('Edited Rust, compiler errors, code navigation, ZIP and changed WASM passed')
  const other = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  await other.goto(url)
  const tap = (name) => other.getByRole('button', { name, exact: true }).tap()
  await tap('Increment')
  await other.waitForFunction(() => document.querySelector('output')?.textContent === '1')
  await tap('View code')
  await tap('Edit Rust')
  await tap('Run')
  await other.getByText('Deployed', { exact: true }).waitFor()
  await other.waitForFunction(() => document.querySelector('output')?.textContent === '0')
  await other.getByRole('button', { name: 'Increment' }).click()
  await other.waitForFunction(() => document.querySelector('output')?.textContent === '1')
  await other.reload()
  await other.getByText('Deployed', { exact: true }).waitFor()
  await other.waitForFunction(() => document.querySelector('output')?.textContent === '1')
  await other.screenshot({ path: '.lab/phone.png' })
  assert.ok(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await click('Refresh count')
  await page.getByText('get_count → 7').waitFor()
  await click('Counter')
  await click('Restore starter')
  await click('Restore and run')
  await ready(0)
  await click('Increment')
  await ready(1)
  assert.deepEqual(errors, [])
  console.log('Isolated mobile sandbox, restored starter, and clean browser console passed')
} catch (error) {
  console.log(errors, (await page.locator('body').innerText()).slice(-1100))
  await page.screenshot({ path: '.lab/fail.png' })
  throw error
} finally {
  await browser.close()
}

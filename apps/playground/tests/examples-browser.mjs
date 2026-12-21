import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'

const url = process.env.BASE_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  proxy:
    url.startsWith('https:') && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
})
await mkdir('.lab', { recursive: true })
const page = await browser.newPage({ viewport: { width: 1366, height: 820 } })
const errors = []
const api = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('request', (req) => {
  if (new URL(req.url()).pathname.startsWith('/api/')) api.push(req.method())
})
page.setDefaultTimeout(19000)
const button = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
const ready = (n) =>
  page.waitForFunction((n) => document.querySelector('output')?.textContent === String(n), n)
async function call(name, ...args) {
  await click(name)
  if (args.length) {
    for (const [i, arg] of args.entries()) await page.locator('dialog input').nth(i).fill(String(arg))
    await click('Execute')
  }
}
async function checkZip(id, mobile = false) {
  await click(mobile ? 'More options' : 'Export')
  const event = page.waitForEvent('download')
  await click(mobile ? 'Export project (.zip)' : 'Labcoat project (.zip)')
  const item = await event
  assert.equal(item.suggestedFilename(), 'labcoat-' + id + '.zip')
  await item.saveAs('.lab/' + id + '.zip')
  const files = unzipSync(await readFile('.lab/' + id + '.zip'))
  assert.ok(files['contracts/' + id + '/src/lib.rs'] && files['tests/' + id + '.rs'])
  assert.ok(!Object.keys(files).some((name) => /wallet|\.env|labcoat.lock/.test(name)))
}
try {
  await page.goto(url + '?example=counter')
  await click('Counter')
  await page.screenshot({ path: '.lab/gallery.png' })
  await click('Token')
  await page.screenshot({ path: '.lab/token.png' })
  await click('Try in browser')
  await ready(0)
  await call('Claim')
  await ready(10)
  await call('Mint', 990)
  await ready(1000)
  await call('Claim')
  await page.locator('.hint').filter({ hasText: 'supply cap exceeded' }).waitFor()
  await ready(1000)
  await click('Restart preview')
  await ready(0)
  await checkZip('token')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.insertText('// My saved draft\n')
  await page.locator('output').waitFor({ state: 'detached' })
  assert.equal(await button('Try in browser').count(), 0)
  await click('Token')
  await click('Poll')
  await click('Try in browser')
  await ready(0)
  await call('Vote yes')
  await ready(100)
  await call('Vote no')
  await ready(50)
  await checkZip('poll')
  await click('Poll')
  await click('Token')
  await page.getByText('// My saved draft').first().waitFor()
  await click('Token')
  await click('Restore starter')
  await click('Restore only')
  await button('Try in browser').waitFor()
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(url)
  await ready(0)
  const reset = await button('Reset').boundingBox()
  assert.ok(reset.y + reset.height <= (await page.locator('nav').boundingBox()).y)
  await click('Increment')
  await ready(1)
  await click('History')
  await page.locator('.entry').filter({ hasText: 'increment()' }).click()
  assert.match(await page.locator('.target').innerText(), /checked_add/)
  await click('Edit Rust')
  await page.locator('.mobile-tabs').getByText('Interact').click()
  await ready(1)
  await click('Choose example, Counter')
  await page.locator('.choice').filter({ hasText: 'Calculator' }).click()
  await ready(0)
  async function calculate(method, a, b) {
    await click(method)
    await page.locator('dialog input').first().fill(String(a))
    await page.locator('dialog input').last().fill(String(b))
    await page.locator('dialog button[type="submit"]').click()
  }
  await calculate('Multiply', 6, 7)
  await ready(42)
  await page.screenshot({ path: '.lab/mobile-calc.png' })
  await calculate('Divide', 10, 0)
  await page.locator('.feedback').filter({ hasText: 'division by zero' }).waitFor()
  await ready(42)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await checkZip('calculator', true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url + '?example=token&mode=browser')
  await ready(0)
  await call('Claim')
  await ready(10)
  await click('Code')
  await click('Edit Rust')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.insertText('// Keep my edits\n')
  await page.reload()
  await page.getByText('// Keep my edits').first().waitFor()
  assert.equal(await button('Claim').count(), 0)
  await page.goto(url + '?example=poll&mode=browser')
  await click('Vote yes')
  await ready('100%')
  await click('Vote no')
  await ready('50%')
  assert.deepEqual(api, [])
  assert.deepEqual(errors, [])
  console.log(
    'Examples, browser WASM, reverts, drafts, export, mobile and browser links passed with zero API calls',
  )
} catch (e) {
  console.log(errors, api, (await page.locator('body').innerText()).slice(-560))
  await page.screenshot({ path: '.lab/examples-fail.png' })
  throw e
} finally {
  await browser.close()
}

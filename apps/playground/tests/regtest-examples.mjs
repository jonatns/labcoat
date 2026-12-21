import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const url = process.env.BASE_URL || 'http://127.0.0.1:3000'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  proxy:
    url.startsWith('https:') && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
})
const page = await browser.newPage({ viewport: { width: 1366, height: 820 } })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('response', (res) => {
  if (res.status() >= 400) errors.push([res.status(), new URL(res.url()).pathname])
})
page.setDefaultTimeout(40000)
const click = (name) => page.getByRole('button', { name, exact: true }).click()
const count = (value) =>
  page.waitForFunction((n) => document.querySelector('output')?.textContent === String(n), value)
try {
  await page.goto(url + '?example=token&mode=browser')
  await count(0)
  await click('Claim')
  await count(10)
  const cases = [
    ['Token', 'Mint', [45], 45],
    ['Poll', 'Vote yes', [], 100],
    ['Calculator', 'Multiply', [6, 7], 42],
    ['Counter', 'Increment', [], 1],
  ]
  for (const [i, [name, method, args, result]] of cases.entries()) {
    if (i) {
      await click(cases[i - 1][0])
      await click(name)
    }
    await click('Run')
    await page.getByText('Deployed', { exact: true }).waitFor()
    await count(0)
    await click(method)
    if (args.length) {
      for (const [j, value] of args.entries())
        await page.locator('dialog input').nth(j).fill(String(value))
      await click('Execute')
    }
    await count(result)
    await page.reload()
    await page.getByText('Deployed', { exact: true }).waitFor()
    await count(result)
    assert.equal(await page.locator('.transaction').count(), 2)
    console.log(name, 'deployed, called', method, 'and reconnected at', result)
  }
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-670))
  await page.screenshot({ path: '.lab/regtest-fail.png' })
  throw e
} finally {
  await browser.close()
}

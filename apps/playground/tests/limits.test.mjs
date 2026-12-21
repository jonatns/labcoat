import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLimits } from '../server/limits.mjs'
test('the hosted VM enforces rolling per-client and absolute usage limits', () => {
  let clock = 0
  const limit = createLimits(() => clock)
  function send(key, path = '/run') {
    const req = { get: () => key, path }
    const res = {
      set() {
        return this
      },
      status(code) {
        this.code = code
        return this
      },
      json() {
        return this.code
      },
    }
    return limit(req, res, () => 200)
  }
  assert.equal(send(''), 403)
  const ip = 'a'.repeat(64)
  for (let i = 0; i < 5; i++) assert.equal(send(ip), 200)
  assert.equal(send(ip), 429)
  for (let i = 0; i < 35; i++) assert.equal(send(ip, '/call'), 200)
  assert.equal(send(ip, '/call'), 429)
  clock += 60000
  for (let i = 0; i < 55; i++) assert.equal(send(i.toString(16).padStart(64, '0')), 200)
  assert.equal(send(ip), 429)
  for (let i = 0; i < 505; i++) assert.equal(send(i.toString(16).padStart(64, '0'), '/call'), 200)
  assert.equal(send(ip, '/call'), 429)
})

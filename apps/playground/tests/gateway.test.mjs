import { test } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/play.js'
import { Sandbox } from '@vercel/sandbox'
import { randomUUID } from 'node:crypto'
function request(op, body, headers = {}) {
  return handler(
    {
      url: '/api/play?op=' + op,
      method: body ? 'POST' : 'GET',
      body,
      headers: {
        host: 'play.labcoat.sh',
        'x-playground': '1',
        'content-type': 'application/json',
        ...headers,
      },
    },
    {
      setHeader() {},
      status(code) {
        this.code = code
        return this
      },
      json() {
        return this.code
      },
    },
  )
}
test('only valid Run requests can start a hosted sandbox', async (t) => {
  // This suite never contacts Vercel or creates a VM.
  t.mock.method(Sandbox, 'list', async () => ({ sandboxes: [] }))
  t.mock.method(Sandbox, 'getOrCreate', async () => {
    throw Error('Unexpected allocation')
  })
  assert.equal(await request('run', { source: 'a' }, { origin: 'https://other.example' }), 403)
  assert.equal(await request('run', { source: 'a' }, { 'sec-fetch-site': 'cross-site' }), 403)
  assert.equal(await request('run', { source: 'a'.repeat(65537) }), 400)
  assert.equal(await request('run', { source: ' ' }), 400)
  assert.equal(await request('export', { source: 'a' }), 404)
  const headers = { 'x-sandbox': randomUUID() }
  const call = { hash: 'a'.repeat(64), name: 'add', values: ['0', '1'] }
  assert.equal(await request('call', call), 410)
  assert.equal(await request('call', { ...call, values: [String(2n ** 128n)] }, headers), 400)
  assert.equal(await request('call', { ...call, name: 'not a method' }, headers), 400)
  assert.equal(Sandbox.list.mock.callCount(), 0)
  assert.equal(await request('call', call, headers), 410)
  assert.equal(await request('session', null, headers), 410)
  assert.equal(await request('artifacts/wasm', null, headers), 410)
  assert.equal(Sandbox.getOrCreate.mock.callCount(), 0)
})

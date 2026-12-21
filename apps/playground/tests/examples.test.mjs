import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compile, digest } from '../server/compiler.mjs'
import { getSession, interact, closeNetworks, deploy } from '../server/network.mjs'
import manifest from '../src/examples.json' with { type: 'json' }

after(closeNetworks)
const scenarios = {
  token: [
    ['claim', [], '10'],
    ['mint', ['990'], '1000'],
    ['claim', [], '1000', 'revert'],
  ],
  poll: [
    ['vote_yes', [], '100'],
    ['vote_no', [], '50'],
    ['vote_yes', [], '66'],
  ],
  calculator: [
    ['add', ['2', '3'], '5'],
    ['multiply', ['6', '7'], '42'],
    ['divide', ['11', '2'], '5'],
    ['divide', ['10', '0'], '5', 'revert'],
  ],
}
let previous
for (const [id, info] of Object.entries(manifest)) {
  test(id + ' matches bundled source and ABI and works on Labcoat Network', async () => {
    const file = id === 'counter' ? 'project/contracts/counter/src/lib.rs' : 'examples/' + id + '.rs'
    assert.equal(digest(await readFile(file)), info.hash)
    assert.equal(digest(await readFile('examples/' + id + '.wasm')), info.wasmHash)
    if (!scenarios[id]) return
    const build = await compile(await readFile(file, 'utf8'))
    const d = await deploy(build, Date.now(), previous)
    previous = d.id
    assert.deepEqual(d.abi, info.abi)
    assert.equal(d.count, '0')
    for (const [method, values, expected, status = 'success'] of scenarios[id]) {
      const result = await interact(getSession(d.id), method, values)
      assert.equal(result.count, expected)
      if (status === 'revert') assert.match(result.events[0].status, /^revert/)
      else assert.equal(result.events[0].status, status)
    }
  })
}

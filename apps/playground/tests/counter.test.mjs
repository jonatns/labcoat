import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compile, RequestError } from '../server/compiler.mjs'
import { getSession, interact, closeNetworks, deploy, artifact } from '../server/network.mjs'

const srcPath = 'contracts/counter/src/lib.rs'
const starter = await readFile('project/' + srcPath, 'utf8')
after(closeNetworks)

test('starter matches the pinned Cargo release build and uses the source cache', async () => {
  const first = await compile(starter)
  const cargo = await readFile('project/target/wasm32-unknown-unknown/release/counter.wasm')
  assert.deepEqual(first.wasm, cargo)
  assert.ok((await compile(starter)).cached)
})

test('invalid code returns the Rust location before provisioning a network', async () => {
  const invalid = starter.replace('STEP: u128 = 1', 'STEP: u128 = "invalid"')
  await assert.rejects(
    compile(invalid),
    (error) =>
      error instanceof RequestError &&
      error.status === 422 &&
      error.diagnostics.some((d) => d.line === 12 && d.code === 'E0308'),
  )
  await assert.rejects(compile('a'.repeat(65537)), /64 KiB/)
})

test('a new ABI method commits large u128 values and an instance can be replaced', async () => {
  const modified = starter
    .replace(
      '#[opcode(20)]',
      `#[opcode(4)]
    #[returns(u128)]
    Store { value: u128 },
    #[opcode(20)]`,
    )
    .replace(
      'fn get_count(',
      `fn store(&self, value: u128) -> Result<CallResponse> {
        self.set_count(value)
    }
    fn get_count(`,
    )
  const current = await deploy(await compile(modified), Date.now())
  const s = getSession(current.id)
  const method = current.abi.methods.find((m) => m.name === 'store')
  assert.deepEqual(method.params, [{ name: 'value', type: 'u128' }])
  const value = '90909090909090909090909'
  const result = await interact(s, 'store', [value])
  assert.equal(result.count, value)
  assert.equal(result.events[0].status, 'success')
  assert.match(result.events[0].txid, /^[a-f0-9]{64}$/)
  assert.equal((await interact(s, 'get_count')).count, value)
  await assert.rejects(interact(s, 'store', [(2n ** 128n).toString()]), /unsigned/)
  await assert.rejects(interact(s, 'initialize', []), /deployed method/)
  const second = await deploy(await compile(starter), Date.now(), current.id)
  assert.equal(second.count, '0')
  assert.throws(() => getSession(current.id), /expired/)
  assert.deepEqual(await artifact(getSession(second.id), 'wasm'), (await compile(starter)).wasm)
})

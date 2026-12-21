import { createServer } from 'node:net'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, writeFile, rm, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { config, execute, RequestError } from './compiler.mjs'

const sessions = new Map()
const hosted = process.env.PLAYGROUND_PUBLIC === '1'
const ttl = (hosted ? 5 : 30) * 60 * 1000
let starting = 0
async function portNumber() {
  const listener = createServer()
  await new Promise((ok, fail) => listener.once('error', fail).listen(0, '127.0.0.1', ok))
  const port = listener.address().port
  await new Promise((ok) => listener.close(ok))
  return port
}

async function command(session, ...args) {
  const { cwd, env } = session
  const { stdout } = await execute(config.cli, ['--json', '--network', 'labcoat', ...args], {
    cwd,
    env,
    timeout: 20000,
    maxBuffer: 1024 * 1024,
  }).catch((error) => {
    if (error.stdout?.trim().startsWith('{')) return error
    throw error
  })
  const { ok, result, error } = JSON.parse(stdout)
  if (!ok)
    throw new RequestError(error?.message?.slice(0, 500) || 'Labcoat rejected the operation.', 422)
  return result
}

async function shutdown(session) {
  if (!session) return
  sessions.delete(session.id)
  try {
    if (session.started) await command(session, 'down')
    await rm(session.cwd, { recursive: true, force: true })
  } catch (err) {
    console.error('Failed to stop a playground instance', err.message)
  }
}
export async function closeNetworks() {
  await Promise.all([...sessions.values()].map(shutdown))
}
setInterval(() => {
  for (const session of sessions.values()) {
    if (!session.busy && Date.now() - session.used > ttl) void shutdown(session)
  }
}, 60000).unref()

async function startNetwork() {
  const port = await portNumber()
  const url = 'http://127.0.0.1:' + port
  const cwd = await mkdtemp(resolve('.lab/network-'))
  const session = {
    id: randomUUID(),
    cwd,
    used: Date.now(),
    events: [],
    env: {
      HOME: cwd,
      PATH: '/usr/bin:/bin',
      LABCOAT_DATA_HOME: cwd,
      LABCOAT_RECORDS_DIR: cwd,
      LABCOAT_RUNTIME_DIR: config.runtime,
      LABCOAT_RPC_PORT: String(port),
      LABCOAT_RPC_URL: url,
      LABCOAT_NETWORK: 'labcoat',
    },
  }
  try {
    await mkdir(cwd + '/build')
    await writeFile(cwd + '/labcoat.toml', 'network = "labcoat"\nfee_rate = 2.0\n')
    session.started = true
    const up = await command(session, 'up', '--ci')
    if (
      up.endpoints.rpc !== url ||
      up.status.network !== 'labcoat' ||
      up.status.bitcoin_network !== 'regtest' ||
      !up.status.is_ready ||
      !up.wallet.balanceSats
    )
      throw Error('Private regtest did not start correctly.')
    return session
  } catch (e) {
    await shutdown(session)
    throw e
  }
}

function record(s, method, receipt) {
  const last = s.count
  s.events.unshift({ method, time: Date.now(), before: last, ...receipt })
  s.events.length = Math.min(80, s.events.length)
}
async function readCount(s) {
  const read = await command(s, 'simulate', s.alkane, 'get_count')
  if (read.status !== 'success' || !/^\d+$/.test(read.decoded?.uint))
    throw new RequestError('get_count must return a u128 value. Check the contract and run again.', 422)
  s.count = read.decoded.uint
  if (s.events.length) s.events[0].after = s.count
}
function state(s) {
  const { id, alkane, abi, count, events, hash, wasmHash, size, buildMs, cached, runMs, diagnostics } = s
  return { id, alkane, abi, count, events, hash, wasmHash, size, buildMs, cached, runMs, diagnostics }
}
export function getSession(id) {
  const s = sessions.get(id)
  if (!s) throw new RequestError('Your sandbox has expired. Run the contract to start a new one.', 410)
  if (s.busy) throw new RequestError('Another operation is still running.', 409)
  s.used = Date.now()
  return s
}
export async function deploy(build, start, previous) {
  if (sessions.size + starting >= (hosted ? 6 : 12) || starting >= (hosted ? 2 : 3))
    throw new RequestError('All sandboxes are busy. Please try again later.', 429)
  starting++
  let s
  try {
    const buildMs = Date.now() - start
    s = await startNetwork()
    const { wasm, hash, wasmHash, cached, diagnostics } = build
    await writeFile(s.cwd + '/build/counter.wasm', wasm)
    const receipt = await command(s, 'deploy', '--wasm', 'build/counter.wasm')
    if (receipt.status !== 'success' || !receipt.alkanesId)
      throw new RequestError('Deployment reverted. Check initialize and run again.', 422)
    const alkane = receipt.alkanesId
    const { abi } = await command(s, 'abi', 'fetch', alkane, '--out', 'build/counter.abi.json')
    if (!abi.methods.some((m) => m.name === 'get_count' && !m.params.length && m.returns === 'u128'))
      throw new RequestError('The Counter playground needs a get_count method returning u128.', 422)
    Object.assign(s, { abi, alkane, hash, wasmHash, size: wasm.length, buildMs, cached, diagnostics })
    record(s, 'deploy', receipt)
    await readCount(s)
    s.runMs = Date.now() - start
    sessions.set(s.id, s)
    if (previous && sessions.has(previous) && !sessions.get(previous).busy)
      void shutdown(sessions.get(previous))
    return state(s)
  } catch (err) {
    await shutdown(s)
    throw err
  } finally {
    starting--
  }
}

export async function interact(s, name, values) {
  s.busy = true
  try {
    if (name && name !== 'get_count') {
      const method = s.abi.methods.find((m) => m.name === name && m.opcode !== 0)
      if (
        !method ||
        !/^[a-z][a-z0-9_]{0,63}$/.test(name) ||
        !Array.isArray(values) ||
        values.length !== method.params.length ||
        values.some(
          (v, i) =>
            typeof v !== 'string' ||
            !/^\d{1,39}$/.test(v) ||
            BigInt(v) >= 2n ** 128n ||
            method.params[i].type !== 'u128',
        )
      )
        throw new RequestError('Select a deployed method and provide valid unsigned integers.')
      const receipt = await command(s, 'call', s.alkane, name, ...values)
      record(s, name, receipt)
    }
    await readCount(s)
    return state(s)
  } finally {
    s.busy = false
  }
}

export function artifact(s, kind) {
  const file = { wasm: 'counter.wasm', abi: 'counter.abi.json' }[kind]
  if (typeof file !== 'string') throw new RequestError('Unknown artifact.', 404)
  return readFile(s.cwd + '/build/' + file)
}

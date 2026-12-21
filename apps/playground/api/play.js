import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Sandbox } from '@vercel/sandbox'
import snapshotId from '../snapshot.js'

const cwd = '/vercel/playground'
const drop = ['--no-new-privs', '--ambient-caps=-all', '--inh-caps=-all', '--bounding-set=-all']
// Ship trusted runtime fixes with the Function. Only toolchain and dependency
// changes require a new VM image. Separate preview and production sessions.
const runtimeFiles = ['compiler', 'dispatch', 'index', 'limits', 'network'].map((name) => ({
  path: cwd + '/server/' + name + '.mjs',
  content: readFileSync('server/' + name + '.mjs'),
}))
const version = createHash('sha256').update(snapshotId)
for (const file of runtimeFiles) version.update(file.path).update(file.content)
const poolName =
  (process.env.VERCEL_ENV === 'production' ? 'play-' : 'preview-') + version.digest('hex').slice(0, 16)
const allowed = new Map([
  ['run', 'POST'],
  ['call', 'POST'],
  ['session', 'GET'],
  ['artifacts/abi', 'GET'],
  ['artifacts/wasm', 'GET'],
])
const clients = new Map()

// This cheap preliminary throttle is per Function instance. The single VM
// enforces the authoritative sliding windows and lifetime caps.
function throttled(client) {
  const now = Date.now()
  if (clients.size > 2048) clients.clear()
  const recent = (clients.get(client) || []).filter((t) => now - t < 60000)
  if (recent.length >= 45) return true
  clients.set(client, [...recent, now])
  return false
}
async function pool(canStart) {
  // A stopped nonpersistent sandbox cannot be resumed. Reuse an active
  // worker across time boundaries, then choose a new name after expiry.
  const { sandboxes } = await Sandbox.list({ sortBy: 'createdAt', sortOrder: 'desc', limit: 10 })
  const current = sandboxes.find(
    (s) => s.status === 'running' && (s.name === poolName || s.name.startsWith(poolName + '-')),
  )
  // Reading an expired tab or requesting an artifact never boots a billable VM.
  if (!current && !canStart) return
  // Name uniqueness prevents request fan-out from allocating more VMs.
  const s = current
    ? await Sandbox.get({ name: current.name, resume: false })
    : await Sandbox.getOrCreate({
        name: poolName + '-' + Math.floor(Date.now() / 1200000),
        source: { type: 'snapshot', snapshotId },
        region: 'iad1',
        networkPolicy: 'deny-all',
        persistent: false,
        ports: [],
        resources: { vcpus: 1 },
        timeout: 1200000,
        onCreate: async (vm) => {
          await vm.writeFiles(runtimeFiles)
          await vm.runCommand({
            cwd,
            cmd: 'setpriv',
            args: [...drop, 'node', 'server/index.mjs'],
            env: { PLAYGROUND_PUBLIC: '1', HOST: '127.0.0.1', PORT: '3000' },
            detached: true,
          })
        },
      })
  if (s.persistent || s.networkPolicy !== 'deny-all' || s.status !== 'running')
    throw Error('Runtime not ready')
  return s
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  const op = new URL(req.url, 'https://play.labcoat.sh').searchParams.get('op')
  if (!allowed.has(op) || req.method !== allowed.get(op))
    return res.status(404).json({ message: 'Unknown operation.' })
  const site = req.headers['sec-fetch-site']
  const origin = req.headers.origin
  if (
    req.headers['x-playground'] !== '1' ||
    (site && site !== 'same-origin') ||
    (origin && origin !== 'https://play.labcoat.sh' && origin !== 'https://' + req.headers.host)
  )
    return res.status(403).json({ message: 'Use the playground to run a contract.' })
  const client = createHash('sha256')
    .update(String(req.headers['x-real-ip'] || 'unknown'))
    .digest('hex')
  if (throttled(client)) {
    res.setHeader('Retry-After', '60')
    return res.status(429).json({ message: 'Too many requests. Wait a minute before trying again.' })
  }
  const id = req.headers['x-sandbox'] || ''
  if (
    (id && !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)) ||
    (!id && op !== 'run')
  )
    return res.status(410).json({ message: 'Run to start a new session.' })
  let body
  if (req.method === 'POST') {
    if (
      req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
      Number(req.headers['content-length']) > 163840
    )
      return res.status(413).json({ message: 'Expected a small JSON request.' })
    body = req.body
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return res.status(400).json({ message: 'Invalid request.' })
    if (op === 'run') {
      if (
        typeof body.source !== 'string' ||
        !body.source.trim() ||
        Buffer.byteLength(body.source) > 65536
      )
        return res.status(400).json({ message: 'Enter Rust source up to 64 KiB.' })
      body = { source: body.source, previous: id }
    } else {
      const { name, values, hash } = body
      if (
        typeof name !== 'string' ||
        !/^[a-z][a-z0-9_]{0,63}$/.test(name) ||
        typeof hash !== 'string' ||
        !/^[a-f0-9]{64}$/.test(hash) ||
        !Array.isArray(values) ||
        values.length > 64 ||
        values.some((v) => typeof v !== 'string' || !/^[0-9]{1,39}$/.test(v) || BigInt(v) >= 2n ** 128n)
      )
        return res
          .status(400)
          .json({ message: 'Expected a deployed method and unsigned 128-bit integers.' })
      body = { name, values, hash }
    }
    if (Buffer.byteLength(JSON.stringify(body)) > 163840)
      return res.status(413).json({ message: 'Request exceeds the playground limit.' })
  }
  let stage = 'boot'
  try {
    const s = await pool(op === 'run')
    if (!s)
      return res.status(410).json({ message: 'Your sandbox expired. Press Run for a fresh chain.' })
    stage = 'input'
    const path = cwd + '/.lab/request-' + randomUUID() + '.json'
    await s.writeFiles([
      { path, content: Buffer.from(JSON.stringify({ op, client, id, body })), mode: 0o600 },
    ])
    stage = 'execute'
    const r = await s.runCommand({
      cwd,
      cmd: 'setpriv',
      args: [...drop, 'node', 'server/dispatch.mjs', path],
    })
    if (r.exitCode !== 0) throw Error('Dispatch failed ' + r.exitCode)
    const reply = JSON.parse(await r.stdout())
    if (reply.retry) res.setHeader('Retry-After', reply.retry)
    res.setHeader('Content-Type', reply.mime)
    return res.status(reply.status).send(Buffer.from(reply.data, 'base64'))
  } catch (err) {
    console.error(
      'playground',
      stage,
      err.name,
      err.status || err.statusCode || '',
      stage === 'boot' ? err.message?.slice(0, 180) : '',
    )
    return res.status(503).json({ message: 'Playground unavailable. Please try again in a moment.' })
  }
}

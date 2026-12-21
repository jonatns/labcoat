import { createLimits } from './limits.mjs'
import express from 'express'
import { zipSync } from 'fflate'
import { readFile } from 'node:fs/promises'
import { compile, RequestError } from './compiler.mjs'
import { deploy, interact, getSession, artifact, closeNetworks } from './network.mjs'

const files = [
  'README.md',
  'contracts/counter/rustfmt.toml',
  'Cargo.toml',
  'Cargo.lock',
  'labcoat.toml',
  'rust-toolchain.toml',
  'LICENSE',
  'deploy.rs',
  '.gitignore',
  'src/lib.rs',
  'tests/counter.rs',
  'tests/e2e.rs',
  'contracts/counter/Cargo.toml',
]
const template = Object.fromEntries(
  await Promise.all(files.map(async (name) => [name, await readFile('project/' + name)])),
)
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set(
    'Content-Security-Policy',
    req.path === '/example-worker.js'
      ? "default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'"
      : "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'",
  )
  next()
})
app.use(express.static('dist'))
if (process.env.PLAYGROUND_PUBLIC === '1') app.use('/api', createLimits())
app.use(
  '/api',
  (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.get('X-Playground') !== '1' || req.get('Sec-Fetch-Site') === 'cross-site')
      return res.status(403).json({ message: 'Open the playground to use this API.' })
    next()
  },
  express.json({ limit: '160kb' }),
)
app.post('/api/run', async (req, res) => {
  const start = Date.now()
  const build = await compile(req.body?.source)
  res.json(await deploy(build, start, req.body.previous))
})
app.post('/api/call', async (req, res) => {
  const s = getSession(req.get('X-Sandbox'))
  if (req.body?.hash !== s.hash)
    throw new RequestError('Source has changed. Run again before calling methods.', 409)
  res.json(await interact(s, req.body.name, req.body.values))
})
app.get('/api/session', async (req, res) => {
  res.json(await interact(getSession(req.get('X-Sandbox'))))
})
app.get('/api/artifacts/:kind', async (req, res) => {
  const s = getSession(req.get('X-Sandbox'))
  const bytes = await artifact(s, req.params.kind)
  res.type('application/octet-stream').send(bytes)
})
app.post('/api/export', (req, res) => {
  const source = req.body?.source
  if (typeof source !== 'string' || Buffer.byteLength(source) > 65536)
    throw new RequestError('Source exceeds 64 KiB.')
  const archive = zipSync({ ...template, 'contracts/counter/src/lib.rs': Buffer.from(source) })
  res.type('application/zip').send(Buffer.from(archive))
})
app.use((error, req, res, next) => {
  if (error instanceof RequestError)
    return res.status(error.status).json({ message: error.message, diagnostics: error.diagnostics })
  if (error.type === 'entity.too.large' || error.type === 'entity.parse.failed')
    return res.status(400).json({ message: 'Invalid request or source too large.' })
  console.error('Playground operation failed:', error.code, error.message.slice(0, 200))
  res
    .status(500)
    .json({ message: 'The sandbox could not complete this operation. Run the contract again.' })
})
const port = Number(process.env.PORT || 3000)
const server = app.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log('Labcoat Playground on port ' + port),
)
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => {
    server.close(async () => {
      await closeNetworks()
      process.exit(0)
    })
  })

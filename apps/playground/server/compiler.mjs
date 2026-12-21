import { mkdir, readFile, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { promisify, stripVTControlCharacters } from 'node:util'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
export const execute = promisify(execFile)
export const config = JSON.parse(await readFile('.lab/config.json', 'utf8'))
export const digest = (data) => createHash('sha256').update(data).digest('hex')
export class RequestError extends Error {
  constructor(message, status = 400, diagnostics = []) {
    super(message)
    this.status = status
    this.diagnostics = diagnostics
  }
}

function diagnostics(stderr) {
  const issues = []
  for (const line of stderr.split('\n')) {
    if (!line.startsWith('{')) continue
    const issue = JSON.parse(line)
    const span = issue.spans?.find((s) => s.is_primary && s.file_name.endsWith('lib.rs'))
    if (!['error', 'warning'].includes(issue.level) || issue.message.startsWith('aborting due')) continue
    issues.push({
      level: issue.level,
      line: span?.line_start,
      column: span?.column_start,
      message: stripVTControlCharacters([issue.message, span?.label].filter(Boolean).join(' — ')).slice(
        0,
        500,
      ),
      code: issue.code?.code,
    })
    if (issues.length === 12) break
  }
  return issues
}

const cache = new Map()
let active = 0
export async function compile(source) {
  if (typeof source !== 'string' || !source.trim() || Buffer.byteLength(source) > 65536)
    throw new RequestError('Enter Rust source up to 64 KiB.')
  const hash = digest(source)
  if (cache.has(hash)) return { ...cache.get(hash), cached: true }
  if (active >= 2) throw new RequestError('The compiler is busy. Try again shortly.', 429)
  active++
  let job
  try {
    job = await mkdtemp(resolve('.lab/job-'))
    await mkdir(job + '/contracts/counter/src', { recursive: true })
    await writeFile(job + '/contracts/counter/src/lib.rs', source)
    const targets = ['release', 'wasm32-unknown-unknown/release'].map((t) =>
      resolve('project/target', t),
    )
    // Mount only the public toolchain, trusted dependencies and this throwaway job.
    // No network, project files, Cargo credentials or Labcoat wallets are visible.
    const args = [
      '--cpu=12',
      '--fsize=16777216',
      '--as=4294967296',
      '--nofile=256',
      'bwrap',
      '--unshare-all',
      '--die-with-parent',
      '--new-session',
      '--ro-bind',
      '/usr/lib',
      '/usr/lib',
      '--ro-bind',
      '/usr/lib64',
      '/usr/lib64',
      '--symlink',
      'usr/lib',
      '/lib',
      '--symlink',
      'usr/lib64',
      '/lib64',
      '--ro-bind',
      config.sysroot,
      '/rust',
      ...targets.flatMap((path) => ['--ro-bind', path, path]),
      '--dev',
      '/dev',
      '--tmpfs',
      '/tmp',
      '--bind',
      job,
      '/job',
      '--chdir',
      '/job',
      '--clearenv',
      '--setenv',
      'PATH',
      '/rust/bin',
      '--setenv',
      'HOME',
      '/tmp',
      '--setenv',
      'LD_LIBRARY_PATH',
      '/rust/lib',
      '/rust/bin/rustc',
      '--sysroot',
      '/rust',
      '-C',
      'linker=/rust/lib/rustlib/x86_64-unknown-linux-gnu/bin/rust-lld',
      ...config.args,
    ]
    const { stderr } = await execute('prlimit', args, {
      env: { PATH: '/usr/bin:/bin' },
      timeout: 18000,
      killSignal: 'SIGKILL',
      maxBuffer: 512 * 1024,
    }).catch((err) => {
      const issues = diagnostics(err.stderr || '')
      if (issues.length) throw new RequestError('Compilation failed', 422, issues)
      if (err.killed || err.signal || err.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')
        throw new RequestError(
          'Build exceeded the sandbox limits. Simplify the code and try again.',
          422,
        )
      throw err
    })
    const wasm = await readFile(job + '/counter.wasm')
    if (wasm.length > 1024 * 1024)
      throw new RequestError('WASM exceeds the 1 MiB playground limit.', 422)
    const build = { wasm, hash, wasmHash: digest(wasm), diagnostics: diagnostics(stderr), cached: false }
    if (cache.size >= 24) cache.delete(cache.keys().next().value)
    cache.set(hash, build)
    return build
  } finally {
    active--
    if (job) await rm(job, { recursive: true, force: true })
  }
}

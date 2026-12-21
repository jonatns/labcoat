// Run once, with only the trusted, bundled Cargo project. Capture Cargo's actual
// release invocation so online edits never run Cargo, a build script or a linker
// selected by a user.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, utimesSync, chmodSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

process.env.CC_wasm32_unknown_unknown ??= 'clang'
const project = resolve('project')
const lab = resolve('.lab')
mkdirSync(lab, { recursive: true, mode: 0o700 })
function run(name, ...args) {
  return execFileSync(name, args, { cwd: project, encoding: 'utf8', maxBuffer: 4e6 }).trim()
}
const cli = run('which', 'labcoat')
if (run(cli, '--version') !== 'labcoat 0.6.0') throw Error('Install Labcoat CLI 0.6.0')
const sysroot = run('rustc', '--print', 'sysroot')
const runtime = resolve(process.env.LABCOAT_RUNTIME_DIR || '.lab/runtime')
process.env.LABCOAT_RUNTIME_DIR = runtime
const binaries = JSON.parse(run(cli, 'binaries', '--download', '--json'))
if (!binaries.ok) throw Error(binaries.error.message)
const wrapper = resolve('server/capture.cjs')
chmodSync(wrapper, 0o755)
process.env.RUSTC_WRAPPER = wrapper
process.env.PLAYGROUND_CAPTURE = resolve(lab, 'args.json')
rmSync(process.env.PLAYGROUND_CAPTURE, { force: true })
// Request a fresh invocation even if dependencies are already built.
const now = new Date()
utimesSync(resolve(project, 'contracts/counter/src/lib.rs'), now, now)
run('cargo', 'build', '--locked', '--release', '-p', 'counter', '--target', 'wasm32-unknown-unknown')
const args = JSON.parse(readFileSync(resolve(lab, 'args.json')))
if (!args.includes('--out-dir') || !args.includes('contracts/counter/src/lib.rs'))
  throw Error('Unexpected Cargo invocation')

args[args.indexOf('--out-dir') + 1] = '/job'

writeFileSync(resolve(lab, 'config.json'), JSON.stringify({ cli, runtime, sysroot, args }, null, 2))
console.log('Counter compiler and Labcoat runtime ready.')

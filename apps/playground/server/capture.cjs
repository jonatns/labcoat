#!/usr/bin/env node
const [rustc, ...args] = process.argv.slice(2)
delete process.env.CARGO_MAKEFLAGS
if (args[args.indexOf('--crate-name') + 1] === 'counter' && args.includes('wasm32-unknown-unknown')) {
  require('node:fs').writeFileSync(process.env.PLAYGROUND_CAPTURE, JSON.stringify(args))
}
require('node:child_process').execFileSync(rustc, args, { stdio: 'inherit' })

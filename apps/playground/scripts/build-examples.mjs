// Use exactly the same pinned compiler and flags as an edited contract.
import { compile } from '../server/compiler.mjs'
import { readFile, writeFile } from 'node:fs/promises'

const manifest = {}
for (const id of ['counter', 'token', 'poll', 'calculator']) {
  const src = id === 'counter' ? 'project/contracts/counter/src/lib.rs' : 'examples/' + id + '.rs'
  const { wasm, hash, wasmHash, diagnostics } = await compile(await readFile(src, 'utf8'))
  if (diagnostics.length) throw Error(JSON.stringify(diagnostics))
  const module = new WebAssembly.Module(wasm)
  const env = Object.fromEntries(
    WebAssembly.Module.imports(module).map((i) => [
      i.name,
      () => {
        throw Error('Unexpected host call in metadata')
      },
    ]),
  )
  const { exports } = new WebAssembly.Instance(module, { env })
  const start = exports.__meta()
  const mem = Buffer.from(exports.memory.buffer)
  const abi = JSON.parse(mem.toString('utf8', start, start + mem.readUInt32LE(start - 4)))
  if (abi.contract.toLowerCase() !== id) throw Error('Unexpected ABI name for ' + id)
  manifest[id] = { hash, wasmHash, abi }
  await writeFile('examples/' + id + '.wasm', wasm)
  console.log(
    id,
    wasm.length,
    abi.methods.map((m) => m.name),
  )
}
await writeFile('src/examples.json', JSON.stringify(manifest, null, 2) + '\n')

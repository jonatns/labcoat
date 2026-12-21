// Minimal single-contract host for the four bundled Alkanes examples.
// The body matches labcoat-test's frame context and ExtendedCallResponse.
// No user-edited code, network, wallet, Bitcoin ledger or external calls.
let module
const storage = new Map()
const read128 = (v, p) => v.getBigUint64(p, true) + (v.getBigUint64(p + 8, true) << 64n)

function execute(opcode, args, commit) {
  // Synthetic self, caller, vout and an empty incoming transfer parcel.
  const words = [2, 1, 0, 0, 0, 0, opcode, ...args]
  const context = new DataView(new ArrayBuffer(words.length * 16))
  words.forEach((value, i) => {
    const n = BigInt(value)
    if (n < 0n || n >= 1n << 128n) throw Error('Enter an unsigned 128-bit integer.')
    context.setBigUint64(i * 16, n, true)
    context.setBigUint64(i * 16 + 8, n >> 64n, true)
  })
  let aborted = false
  const memory = () => instance.exports.memory.buffer
  const array = (p) => new Uint8Array(memory(), p, new DataView(memory()).getUint32(p - 4, true))
  const lookup = (p) => storage.get(array(p).toString()) || new Uint8Array()
  const instance = new WebAssembly.Instance(module, {
    env: {
      __request_context: () => context.byteLength,
      __load_context(p) {
        new Uint8Array(memory(), p, context.byteLength).set(new Uint8Array(context.buffer))
        return 0
      },
      __request_storage: (p) => lookup(p).length,
      __load_storage(key, p) {
        const value = lookup(key)
        new DataView(memory()).setUint32(p - 4, value.length, true)
        new Uint8Array(memory(), p, value.length).set(value)
        return p
      },
      abort() {
        aborted = true
      },
    },
  })
  const bytes = array(instance.exports.__execute())
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  const word = () => {
    const n = read128(view, offset)
    offset += 16
    return n
  }
  const length = () => {
    const n = view.getUint32(offset, true)
    offset += 4
    return n
  }
  const field = () => {
    const n = length()
    if (offset + n > bytes.length) throw Error('Invalid storage entry.')
    const value = bytes.slice(offset, offset + n)
    offset += n
    return value
  }
  const transfers = []
  for (let n = word(); n > 0n; n--) {
    const block = word()
    const tx = word()
    const amount = word()
    transfers.push({ id: block + ':' + tx, amount: String(amount) })
  }
  const updates = new Map()
  for (let n = length(); n > 0; n--) updates.set(field().toString(), field())
  if (aborted) {
    // Alkanes reports the revert selector followed by its UTF-8 reason.
    return { error: new TextDecoder().decode(bytes.subarray(offset + 4)) || 'Call reverted.' }
  }
  if (offset + 16 !== bytes.length) throw Error('Expected a u128 response.')
  const result = String(word())
  if (commit) for (const [k, v] of updates) storage.set(k, v)
  return { result, transfers }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.wasm) {
      if (module) throw Error('Preview already started.')
      module = await WebAssembly.compile(data.wasm)
    }
    const response = execute(data.opcode, data.args, data.opcode !== 20)
    const state = execute(20, [], false)
    if (state.error) throw Error(state.error)
    self.postMessage({ ...response, count: state.result })
  } catch (e) {
    self.postMessage({ fatal: e.message })
  }
}

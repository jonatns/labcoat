import type { Example } from './examples'

export type LocalCall = {
  method: string
  args: string[]
  time: number
  count: string
  transfers?: { id: string; amount: string }[]
  error?: string
}
export type Preview = { count: string; calls: LocalCall[] }

async function digest(bytes: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
}

// Only the bundled module paired with unmodified source can enter this worker.
// Each instance has its own memory. One call at a time, with a hard time limit.
export class BrowserRuntime {
  private worker = new Worker('/example-worker.js')
  constructor(private example: Example) {}

  async start() {
    const response = await fetch(this.example.url)
    if (!response.ok) throw Error('Unable to download the bundled example.')
    const wasm = await response.arrayBuffer()
    if (
      (await digest(wasm)) !== this.example.wasmHash ||
      (await digest(new TextEncoder().encode(this.example.source).buffer)) !== this.example.hash
    )
      throw Error('Example does not match its build. Reload to get the latest files.')
    return this.call('initialize', [], wasm)
  }

  async call(method: string, args: string[], wasm?: ArrayBuffer): Promise<LocalCall> {
    const m = this.example.abi.methods.find((m) => m.name === method)
    if (
      !m ||
      m.params.length !== args.length ||
      args.some((a) => !/^\d{1,39}$/.test(a) || BigInt(a) >= 2n ** 128n)
    )
      throw Error('Enter an unsigned 128-bit integer for each argument.')
    return new Promise((resolve, reject) => {
      const fail = (message: string) => {
        clearTimeout(timer)
        this.stop()
        reject(Error(message))
      }
      const timer = setTimeout(() => fail('Browser preview timed out. Restart the preview.'), 5000)
      this.worker.onerror = () => fail('Browser preview failed to load. You can still run on regtest.')
      this.worker.onmessage = ({ data }) => {
        clearTimeout(timer)
        if (data.fatal) return fail(data.fatal)
        resolve({ ...data, method, args, time: Date.now() })
      }
      this.worker.postMessage({ opcode: m.opcode, args, wasm }, wasm ? [wasm] : [])
    })
  }
  stop() {
    this.worker.terminate()
  }
}

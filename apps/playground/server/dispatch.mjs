// The Vercel gateway places a request file in this VM. No input is interpolated
// into a command or forwarded to a public sandbox port.
import { readFile, unlink } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
const file = process.argv[2]
const data = await readFile(file, 'utf8')
await unlink(file)
const { op, client, id, body } = JSON.parse(data)
const request = {
  method: body ? 'POST' : 'GET',
  headers: {
    'X-Client': client,
    'X-Sandbox': id,
    'X-Playground': '1',
    'Content-Type': 'application/json',
  },
  body: body ? JSON.stringify(body) : undefined,
  signal: AbortSignal.timeout(48000),
}
for (let i = 0; ; i++) {
  try {
    const res = await fetch('http://127.0.0.1:3000/api/' + op, request)
    const response = Buffer.from(await res.arrayBuffer())
    if (response.length > 2 * 1024 * 1024) throw Error('Response exceeds sandbox limit.')
    process.stdout.write(
      JSON.stringify({
        status: res.status,
        mime: res.headers.get('content-type'),
        retry: res.headers.get('retry-after'),
        data: response.toString('base64'),
      }),
    )
    break
  } catch (e) {
    // Only a cold boot that never connected may be retried. Never replay a call.
    if (e.cause?.code !== 'ECONNREFUSED' || i >= 30) throw e
    await delay(100)
  }
}

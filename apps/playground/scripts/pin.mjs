// Release step. Only run against a tested, empty build image. A bootstrap
// snapshot from an interactive session has a short default retention period.
import { Sandbox } from '@vercel/sandbox'
import { writeFile } from 'node:fs/promises'
const id = process.argv[2]
if (!/^snap_[a-zA-Z0-9]+$/.test(id)) throw Error('Expected bootstrap snapshot ID')
const image = await Sandbox.create({
  source: { type: 'snapshot', snapshotId: id },
  region: 'iad1',
  timeout: 120000,
  networkPolicy: 'deny-all',
  persistent: false,
})
let pinned
try {
  const test = await image.runCommand({
    cwd: '/vercel/playground',
    cmd: 'setpriv',
    args: [
      '--no-new-privs',
      '--ambient-caps=-all',
      '--inh-caps=-all',
      '--bounding-set=-all',
      'node',
      '--test',
      'tests/counter.test.mjs',
      'tests/limits.test.mjs',
    ],
  })
  if (test.exitCode !== 0)
    throw Error((await test.stdout()).slice(-1000) + (await test.stderr()).slice(-500))
  pinned = await image.snapshot({ expiration: 0 })
  console.log('Verified playground image:', pinned.snapshotId)
  await writeFile('snapshot.js', 'export default ' + JSON.stringify(pinned.snapshotId) + '\n')
} finally {
  if (!pinned) await image.stop()
}

// A public, non-secret identifier for checking the custom domain after a release.
import { writeFile } from 'node:fs/promises'

const commit = process.env.VERCEL_GIT_COMMIT_SHA
if (commit && /^[0-9a-f]{40}$/.test(commit)) {
  await writeFile('dist/revision.json', JSON.stringify({ commit }) + '\n')
}

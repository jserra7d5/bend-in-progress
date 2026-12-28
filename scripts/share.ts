/** Put this branch's committed work on a public preview address, without touching the live site. */
import { deployed, openPull, previewUrl } from './github.ts'
import { answers, catchUp, prove, read, step, stop } from './lib.ts'

const branch = read('git', 'branch', '--show-current').text
if (!branch || branch === 'main') stop('Previews come from a branch. Run `git switch -c try/<short-name>` (your commits come along), then share again.')
catchUp()
if (!read('git', 'log', '--oneline', 'origin/main..HEAD').text) stop('Nothing here differs from the live site yet.')
await prove()
step('upload', 'git', 'push', '-u', 'origin', branch)
const pull = openPull(branch, read('git', 'log', '-1', '--format=%s').text)
await deployed(read('git', 'rev-parse', 'HEAD').text)
const url = await previewUrl(pull)
if (await answers(url)) step('preview works', 'node', 'scripts/smoke.ts', url)
else console.log(`note: this computer can't open ${url} to check it (blocked network, or the preview asks for a login).`)
console.log(`PREVIEW: ${url} (pull request #${pull.number}). Anyone with the link can open it. The live site has not changed.`)

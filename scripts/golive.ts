/** Make this branch the live site, and don't call it done until the live site proves it. */
import { checked, deployed, github, openPull } from './github.ts'
import { answers, catchUp, LIVE, prove, read, sleep, step, stop } from './lib.ts'

const branch = read('git', 'branch', '--show-current').text
if (!branch || branch === 'main') stop('Only a branch can go live. Run `git switch -c try/<short-name>` first.')
const moved = catchUp(), sha = () => read('git', 'rev-parse', 'HEAD').text
if (!read('git', 'log', '--oneline', 'origin/main..HEAD').text) stop('Nothing here differs from the live site.')
if (moved || read('git', 'rev-parse', `origin/${branch}`).text !== sha()) {
  await prove()
  step('upload', 'git', 'push', '-u', 'origin', branch)
}
const pull = openPull(branch, read('git', 'log', '-1', '--format=%s').text)
await checked(sha())
const { sha: merged } = github<{ sha: string }>(`pulls/${pull.number}/merge`, { merge_method: 'squash', sha: sha() }, 'PUT')
console.log(`ok  merged as ${merged.slice(0, 7)}`)
await deployed(merged)

const version = async () => {
  try { return ((await (await fetch(`${LIVE}/version.json?${Date.now()}`, { signal: AbortSignal.timeout(5000) })).json()) as { commit: string }).commit } catch { return '' }
}
if (await answers(LIVE)) {
  for (let i = 0; i < 24 && (await version()) !== merged; i++) await sleep(5000)
  if ((await version()) !== merged) stop(`merged and built, but ${LIVE} still shows another version. Look at it before saying it's live.`)
  const r = read('node', 'scripts/smoke.ts', LIVE)
  if (!r.ok) stop(`the change is live but the site has problems. Undo it now (see "Undoing" in CLAUDE.md).\n${r.text}`)
} else console.log(`note: this computer can't open ${LIVE}, so it was not checked in a browser here.`)
read('git', 'fetch', 'origin', 'main')
// A finished branch stays finished; the next change starts from what is live.
read('git', 'switch', '-C', 'main', 'origin/main')
console.log(`LIVE: ${LIVE} now has "${pull.title}" (${merged}).`)

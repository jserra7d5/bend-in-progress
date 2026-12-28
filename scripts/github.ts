import { readFileSync } from 'node:fs'
import { read, sleep, stop } from './lib.ts'

/** Named outright: in a cloud session the git remote is a proxy address that `gh` can't work out. */
const REPO = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { repository: { url: string } }).repository.url.match(/github\.com\/([^/]+\/[^/.]+)/)![1]!

/** GitHub's REST API through `gh`. Cloud sessions refuse `gh pr` and `gh issue`, but allow this. */
export function github<T>(path: string, fields: Record<string, string> = {}, method = Object.keys(fields).length ? 'POST' : 'GET'): T {
  const r = read('gh', 'api', '-X', method, `repos/${REPO}/${path}`, ...Object.entries(fields).flatMap(([k, v]) => ['-f', `${k}=${v}`]))
  if (!r.ok) throw new Error(r.text)
  return (r.text ? JSON.parse(r.text) : {}) as T
}

export interface Pull { number: number; title: string }
export const pullFor = (branch: string): Pull | undefined =>
  github<Pull[]>(`pulls?state=open&head=${REPO.split('/')[0]}:${encodeURIComponent(branch)}`)[0]
export const openPull = (branch: string, title: string): Pull =>
  pullFor(branch) ?? github<Pull>('pulls', { head: branch, base: 'main', title, body: 'Opened by `npm run share`. The Vercel comment below has the preview link.' })

/** Wait for Vercel to finish building a commit, and return its address. */
export async function deployed(sha: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    for (const d of github<{ id: number; creator: { login: string } }[]>(`deployments?sha=${sha}`)) {
      const [s] = github<{ state: string; environment_url: string }[]>(`deployments/${d.id}/statuses`)
      if (s?.state === 'success' && s.environment_url) return s.environment_url
      if (s?.state === 'failure' || s?.state === 'error') stop(`Vercel could not build ${sha.slice(0, 7)}. The live site is unaffected. ${blocked(sha)}`)
    }
    const why = blocked(sha)
    if (why) stop(`Vercel did not deploy ${sha.slice(0, 7)}. The live site is unaffected. ${why}`)
    await sleep(5000)
  }
  return stop(`Vercel had not finished ${sha.slice(0, 7)} after 5 minutes. The live site is unaffected; try again shortly.`)
}

function blocked(sha: string): string {
  const { statuses } = github<{ statuses: { state: string; context: string; description: string; target_url: string }[] }>(`commits/${sha}/status`)
  const bad = statuses.find((s) => /vercel/i.test(s.context) && /failure|error/.test(s.state))
  return bad ? `${bad.description} ${bad.target_url}` : ''
}

/** Wait for the tests GitHub runs on a commit. The rules on `main` refuse a merge without them. */
export async function checked(sha: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const { check_runs: runs } = github<{ check_runs: { name: string; status: string; conclusion: string; html_url: string }[] }>(`commits/${sha}/check-runs`)
    const run = runs.find((r) => r.name === 'check')
    if (run?.status === 'completed') {
      if (run.conclusion !== 'success') stop(`the tests failed on GitHub, so nothing went live. ${run.html_url}`)
      return
    }
    await sleep(5000)
  }
  stop('GitHub had not finished the tests after 5 minutes. Nothing went live; try again shortly.')
}

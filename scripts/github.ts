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

/** Wait for Vercel to finish building a commit. It reports through the commit's status, not GitHub's deployment records. */
export async function deployed(sha: string): Promise<void> {
  console.log(`..  waiting for Vercel to build ${sha.slice(0, 7)} (usually under a minute)`)
  for (let i = 0; i < 60; i++) {
    const { statuses } = github<{ statuses: { state: string; context: string; description: string; target_url: string }[] }>(`commits/${sha}/status`)
    const s = statuses.find((s) => s.context === 'Vercel')
    if (s?.state === 'success') return
    if (s?.state === 'failure' || s?.state === 'error') stop(`Vercel did not deploy ${sha.slice(0, 7)}. The live site is unaffected. ${s.description} ${s.target_url}`)
    await sleep(5000)
  }
  stop(`Vercel had not finished ${sha.slice(0, 7)} after 5 minutes. The live site is unaffected; try again shortly.`)
}

/** The preview address Vercel posts on a pull request. Only Vercel's own comment counts: anyone could write a link. */
export async function previewUrl(pull: Pull): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const comments = github<{ user: { login: string }; body: string }[]>(`issues/${pull.number}/comments`)
    const url = comments.find((c) => c.user.login === 'vercel[bot]')?.body.match(/\[Preview\]\((https:\/\/[\w.-]+\.vercel\.app)\)/)?.[1]
    if (url) return url
    await sleep(5000)
  }
  return stop(`Vercel built the preview but posted no link on pull request #${pull.number}.`)
}

/** Wait for the tests GitHub runs on a commit. The rules on `main` refuse a merge without them. */
export async function checked(sha: string): Promise<void> {
  console.log('..  waiting for the tests on GitHub (usually under a minute)')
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

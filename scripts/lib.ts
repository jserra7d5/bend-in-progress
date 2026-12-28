import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export const LIVE = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { homepage: string }).homepage
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Run a command and return its output. */
export function read(cmd: string, ...args: string[]): { ok: boolean; text: string } {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  return { ok: r.status === 0, text: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() }
}

/** Run a step quietly; on failure show the end of its output and stop. */
export function step(name: string, cmd: string, ...args: string[]): void {
  const started = performance.now(), r = read(cmd, ...args)
  if (!r.ok) stop(`${name} failed.\n${r.text.split('\n').slice(-40).join('\n')}`)
  console.log(`ok  ${name} (${((performance.now() - started) / 1000).toFixed(1)}s)`)
}

export function stop(message: string): never {
  console.error(`STOPPED: ${message}`)
  process.exit(1)
}

export async function answers(url: string): Promise<boolean> {
  try { return (await fetch(url, { signal: AbortSignal.timeout(4000) })).ok } catch { return false }
}

/** Tests, build, then use the built site in a real browser. */
export async function prove(): Promise<void> {
  step('tests', 'npm', 'run', 'check')
  step('build', 'npx', 'vite', 'build')
  const PORT = '4391', url = `http://localhost:${PORT}`
  const server = spawn('node', ['server/index.ts'], { stdio: 'ignore', env: { ...process.env, PORT } })
  try {
    for (let i = 0; i < 40 && !(await answers(`${url}/api/sources`)); i++) await sleep(250)
    const r = read('node', 'scripts/smoke.ts', url)
    if (!r.ok) { server.kill(); stop(`the browser test failed.\n${r.text}`) }
    console.log('ok  browser test; pictures in .screenshots/')
  } finally { server.kill() }
}

/** Bring in whatever else has gone live. Returns true if that changed anything. */
export function catchUp(): boolean {
  if (read('git', 'status', '--porcelain').text) stop('There are uncommitted changes. Commit them first.')
  step('get the latest', 'git', 'fetch', 'origin', 'main')
  const before = read('git', 'rev-parse', 'HEAD').text
  if (!read('git', 'merge', '--no-edit', 'origin/main').ok) {
    read('git', 'merge', '--abort')
    stop('Someone else changed the same lines. Nothing was lost. Run `git merge origin/main`, resolve it keeping both intentions, commit, and try again.')
  }
  return read('git', 'rev-parse', 'HEAD').text !== before
}

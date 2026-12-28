// When a session opens: bring the project up to date and tell Claude where things stand.
import { spawnSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
process.chdir(process.env.CLAUDE_PROJECT_DIR ?? '.')
const run = (cmd, args, timeout = 15_000) => { const r = spawnSync(cmd, args, { encoding: 'utf8', timeout, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }); return { ok: r.status === 0, text: (r.stdout ?? '').trim() } }
const notes = []
const dirty = run('git', ['status', '--porcelain']).text, branch = run('git', ['branch', '--show-current']).text
if (!run('git', ['fetch', '-q', 'origin', 'main']).ok) notes.push('Could not reach GitHub; working from the copy on this computer.')
else if (!dirty && branch === 'main' && !run('git', ['merge', '-q', '--ff-only', 'origin/main']).ok) notes.push('Local and published work have both moved on; `npm run share` will combine them.')
const stamp = (f) => (existsSync(f) ? statSync(f).mtimeMs : 0)
if (stamp('package-lock.json') > stamp('node_modules/.package-lock.json')) notes.push(run('npm', ['ci', '--silent'], 150_000).ok ? 'Installed project packages.' : 'Installing project packages failed; run `npm ci` and fix it before anything else.')
// Cloud machines start without a browser to test with.
if (process.env.CLAUDE_CODE_REMOTE === 'true' && !run('npx', ['playwright', 'install', '--with-deps', 'chromium'], 150_000).ok) notes.push('No test browser could be installed (cdn.playwright.dev may be blocked), so `npm run smoke`, `share` and `golive` will stop at the browser step. Tell the owner.')
if (branch !== 'main') notes.push(`On branch "${branch}", not main.`)
if (dirty) notes.push(`Unsaved work from before:\n${dirty.split('\n').slice(0, 15).join('\n')}`)
const waiting = run('git', ['log', '--oneline', 'origin/main..HEAD']).text
if (waiting) notes.push(`Saved but not yet live:\n${waiting}`)
console.log(notes.length ? notes.join('\n') : 'Project is up to date with the live site; nothing pending.')

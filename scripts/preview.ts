/** Build the site and (re)start it on this computer, left running in the background. Add --open to show it. */
import { spawn } from 'node:child_process'
import { existsSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { answers, read, sleep, step, stop } from './lib.ts'

const PORT = process.env.PORT ?? '4310', URL_HERE = `http://localhost:${PORT}`, PID = `.preview-${PORT}.pid`
step('build', 'npx', 'vite', 'build')

if (existsSync(PID)) {
  const old = readFileSync(PID, 'utf8').trim()
  // Only stop it if that process is still our server; numbers get reused.
  if (read('ps', '-p', old, '-o', 'command=').text.includes('server/index.ts')) { process.kill(Number(old)); await sleep(400) }
}
if (await answers(`${URL_HERE}/api/sources`)) stop(`Something else is already using port ${PORT}. If it is an older copy of this site, stop it; otherwise run with PORT=4311.`)

const log = openSync('preview.log', 'w')
const server = spawn('node', ['server/index.ts'], { detached: true, stdio: ['ignore', log, log], env: { ...process.env, PORT } })
server.unref()
writeFileSync(PID, String(server.pid))
for (let i = 0; i < 40 && !(await answers(`${URL_HERE}/api/sources`)); i++) await sleep(250)
if (!(await answers(`${URL_HERE}/api/sources`))) stop(`The site did not start.\n${readFileSync('preview.log', 'utf8').slice(-2000)}`)
if (process.argv.includes('--open')) read('open', URL_HERE)
console.log(`Preview running: ${URL_HERE}`)

/** Lay out a Vercel deployment (Build Output API v3): static files, plus one function with its data. */
import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import { build } from 'vite'

const OUT = '.vercel/output', FUNC = `${OUT}/functions/api.func`
await rm(OUT, { recursive: true, force: true })
await build({
  configFile: false, logLevel: 'warn', publicDir: false,
  ssr: { noExternal: true },
  build: { ssr: 'server/vercel.ts', outDir: `${FUNC}/server`, target: 'node22', rollupOptions: { output: { format: 'es', entryFileNames: 'index.mjs', codeSplitting: false } } },
})
await mkdir(`${FUNC}/data`, { recursive: true })
await cp('dist', `${OUT}/static`, { recursive: true })
await Promise.all([
  cp('data/seed', `${FUNC}/data/seed`, { recursive: true }),
  cp('server/plain-words.txt', `${FUNC}/server/plain-words.txt`),
  writeFile(`${FUNC}/.vc-config.json`, JSON.stringify({
    runtime: 'nodejs22.x', handler: 'server/index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false,
    // Portland: close to the visitors. The time allows a slow source to finish refreshing after the reply.
    regions: ['pdx1'], maxDuration: 120, memory: 1024,
  }, null, 2)),
  // Lets `npm run golive` see when a change is really live.
  writeFile(`${OUT}/static/version.json`, JSON.stringify({ commit: process.env.VERCEL_GIT_COMMIT_SHA ?? 'local' })),
  writeFile(`${OUT}/config.json`, JSON.stringify({
    version: 3,
    routes: [
      // Unlisted while this is a demo. Remove to let search engines in.
      { src: '/(.*)', headers: { 'x-robots-tag': 'noindex' }, continue: true },
      { src: '/assets/(.*)', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
      { handle: 'filesystem' },
      { src: '/api/(.*)', dest: '/api' },
    ],
  }, null, 2)),
])
console.log('Vercel output ready in', OUT)

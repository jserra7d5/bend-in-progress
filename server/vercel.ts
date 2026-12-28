/**
 * The API as one Vercel function. It starts from the data bundled at build time, answers right away,
 * and refreshes stale sources after responding. Pages and scripts come from Vercel's CDN.
 */
import { getRequestListener } from '@hono/node-server'
import { waitUntil } from '@vercel/functions'
import { app, load, refreshStale } from './live.ts'

const CHECK_MS = 60_000
let checkedAt = 0
await load()

export default getRequestListener((req) => {
  if (Date.now() - checkedAt > CHECK_MS) {
    checkedAt = Date.now()
    waitUntil(refreshStale())
  }
  return app.fetch(req)
})

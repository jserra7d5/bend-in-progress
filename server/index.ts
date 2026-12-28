import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { compress } from 'hono/compress'
import { app, load, projectCount, refreshStale } from './live.ts'

const PORT = Number(process.env.PORT ?? 4310)
const HOST = process.env.HOST ?? 'localhost'

await load()
app.use('/assets/*', async (c, next) => { await next(); c.header('cache-control', 'public, max-age=31536000, immutable') })
app.use('*', compress())
app.use('*', serveStatic({ root: './dist' }))

serve({ fetch: app.fetch, port: PORT, hostname: HOST }, () => console.log(`Bend in Progress: http://${HOST}:${PORT} (${projectCount()} projects ready)`))
void refreshStale()
setInterval(() => void refreshStale(), 60_000).unref()

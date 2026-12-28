import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { SourceStatus } from '../shared/types.ts'
import type { Source } from './sources/source.ts'

interface Saved<T> { fetchedAt: string; rows: T[] }

const CACHE_DIR = new URL('../data/cache/', import.meta.url)
const SEED_DIR = new URL('../data/seed/', import.meta.url)

/**
 * Holds the last good copy of one source. A failed refresh keeps the old rows and records the
 * error, so one broken government server never takes the map down.
 */
export class Cell<T> {
  rows: T[] = []
  private fetchedAt: string | null = null
  private origin: SourceStatus['origin'] = 'none'
  private error: string | null = null
  private inFlight: Promise<boolean> | null = null
  readonly source: Source<T>
  constructor(source: Source<T>) { this.source = source }

  async load(): Promise<void> {
    for (const [origin, dir] of [['cache', CACHE_DIR], ['seed', SEED_DIR]] as const) {
      try {
        const saved = JSON.parse(gunzipSync(await readFile(new URL(`${this.source.id}.json.gz`, dir))).toString()) as Saved<T>
        this.rows = saved.rows; this.fetchedAt = saved.fetchedAt; this.origin = origin
        return
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`[${this.source.id}] unreadable ${origin} file:`, (err as Error).message)
      }
    }
  }

  get stale(): boolean {
    return !this.fetchedAt || Date.now() - Date.parse(this.fetchedAt) > this.source.ttlMinutes * 60_000
  }

  /** Returns true when new rows landed. Concurrent calls share one request. */
  refresh(): Promise<boolean> {
    return (this.inFlight ??= this.doRefresh().finally(() => { this.inFlight = null }))
  }

  private async doRefresh(): Promise<boolean> {
    try {
      const rows = await this.source.fetch()
      this.rows = rows; this.fetchedAt = new Date().toISOString(); this.origin = 'live'; this.error = null
      // Vercel's disk is read-only; there the bundled copy is the starting point.
      if (!process.env.VERCEL) await this.save(CACHE_DIR).catch((err: Error) => console.warn(`[${this.source.id}] could not write cache:`, err.message))
      return true
    } catch (err) {
      this.error = (err as Error).message
      console.warn(`[${this.source.id}] refresh failed, keeping ${this.rows.length} rows:`, this.error)
      return false
    }
  }

  async save(dir: URL): Promise<void> {
    await mkdir(dir, { recursive: true })
    const file = new URL(`${this.source.id}.json.gz`, dir), tmp = new URL(`${this.source.id}.tmp`, dir)
    await writeFile(tmp, gzipSync(JSON.stringify({ fetchedAt: this.fetchedAt, rows: this.rows } satisfies { fetchedAt: string | null; rows: T[] })))
    await rename(tmp, file)
  }

  saveSeed(): Promise<void> { return this.save(SEED_DIR) }

  status(): SourceStatus {
    const { id, label, url } = this.source
    return { id, label, url, rows: this.rows.length, fetchedAt: this.fetchedAt, origin: this.origin, error: this.error }
  }
}

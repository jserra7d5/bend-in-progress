import { createHash } from 'node:crypto'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import { Hono } from 'hono'
import type { Geometry } from 'geojson'
import { fromParams, matcher } from '../shared/filter.ts'
import { type AreaLayerId, ZONE_GROUPS, zoneGroup } from '../shared/layers.ts'
import type { Parcel, Project, SourceStatus } from '../shared/types.ts'
import { toCsv, toFeatures } from './export.ts'
import type { Area } from './growth.ts'
import { isTaxlot } from './lib/text.ts'
import { LotIndex, lotsToCsv } from './lots.ts'
import { parcelAt, parcelByTaxlot } from './parcel.ts'
import { Corners } from './intersections.ts'
import { search, SearchIndex } from './search.ts'
import type { AddressRow, District, LotRow, StreetRow, ZoneRow } from './sources/city.ts'

/** A JSON body compressed once when data changes, not on every request. */
class Packed {
  readonly etag: string
  private readonly plain: Buffer<ArrayBuffer>
  private readonly br: Buffer<ArrayBuffer>
  private readonly gz: Buffer<ArrayBuffer>
  constructor(value: unknown) {
    this.plain = Buffer.from(JSON.stringify(value))
    this.br = brotliCompressSync(this.plain, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } })
    this.gz = gzipSync(this.plain)
    this.etag = `"${createHash('sha1').update(this.plain).digest('base64url').slice(0, 16)}"`
  }
  respond(req: Request): Response {
    const headers: Record<string, string> = { etag: this.etag, 'cache-control': 'no-cache', 'content-type': 'application/json', vary: 'accept-encoding' }
    if (req.headers.get('if-none-match')?.includes(this.etag)) return new Response(null, { status: 304, headers })
    const accepts = req.headers.get('accept-encoding') ?? ''
    if (/\bbr\b/.test(accepts)) return new Response(this.br, { headers: { ...headers, 'content-encoding': 'br' } })
    if (/\bgzip\b/.test(accepts)) return new Response(this.gz, { headers: { ...headers, 'content-encoding': 'gzip' } })
    return new Response(this.plain, { headers })
  }
}

const features = <T>(rows: T[], shape: (r: T) => Geometry, properties: (r: T) => object) =>
  new Packed({ type: 'FeatureCollection', features: rows.map((r) => ({ type: 'Feature', geometry: shape(r), properties: properties(r) })) })

/** Everything a request can read. Replaced whole on refresh, so requests never see half an update. */
export class State {
  projects: Project[] = []
  main = new Packed({ generatedAt: '', projects: [] })
  permits = this.main
  index = new SearchIndex([])
  setProjects(projects: Project[], generatedAt: string): void {
    this.projects = projects
    // Routine permits are 80% of the rows and off by default, so they load on demand.
    this.main = new Packed({ generatedAt, projects: projects.filter((p) => p.category !== 'permits') })
    this.permits = new Packed({ generatedAt, projects: projects.filter((p) => p.category === 'permits') })
  }
  addresses: AddressRow[] = []
  lots = new LotIndex([])
  layers = new Map<string, Packed>()
  setAddresses(rows: AddressRow[]): void { this.addresses = rows; this.index = new SearchIndex(rows) }
  setLots(rows: LotRow[]): void { this.lots = new LotIndex(rows) }
  setDistricts(rows: District[]): void { this.layers.set('districts', features(rows, (r) => r.shape, (r) => ({ name: r.name }))) }
  setZoning(rows: ZoneRow[]): void { this.layers.set('zoning', features(rows, (r) => r.shape, (r) => ({ zone: r.zone, color: ZONE_GROUPS[zoneGroup(r.zone)].color }))) }
  corners = new Corners([])
  setStreets(rows: StreetRow[]): void { this.corners = new Corners(rows); this.layers.set('streets', features(rows, (r) => r.shape, (r) => ({ name: r.name, main: r.main }))) }
  setAreas(id: AreaLayerId, areas: Area[]): void { this.layers.set(id, features(areas, (a) => a.shape, (a) => a.info)) }
}

export interface ParcelLookup {
  byTaxlot(taxlot: string): Promise<Parcel | undefined>
  at(point: [number, number]): Promise<Parcel | undefined>
}

export function createApp(state: State, sources: () => SourceStatus[], parcels: ParcelLookup = { byTaxlot: parcelByTaxlot, at: parcelAt }): Hono {
  const app = new Hono()
  app.get('/api/projects', (c) => state.main.respond(c.req.raw))
  app.get('/api/permits', (c) => state.permits.respond(c.req.raw))
  app.get('/api/sources', (c) => c.json(sources()))
  app.get('/api/search', (c) => c.json(search((c.req.query('q') ?? '').slice(0, 100), state.index, state.projects, state.corners)))

  app.get('/api/export', (c) => {
    const query = new URL(c.req.url).searchParams
    const format = query.get('format') ?? 'geojson'
    if (format !== 'csv' && format !== 'geojson') return c.json({ error: 'format must be csv or geojson.' }, 400)
    let parsed: ReturnType<typeof fromParams>
    try { parsed = fromParams(query) } catch (err) { return c.json({ error: (err as Error).message }, 400) }
    const shown = parsed.categories && new Set(parsed.categories)
    const rows = state.projects.filter((p) => !shown || shown.has(p.category)).filter(matcher(parsed.filter))
    const save: Record<string, string> = query.has('download') ? { 'content-disposition': `attachment; filename="bend-projects-${new Date().toISOString().slice(0, 10)}.${format}"` } : {}
    return format === 'csv'
      ? c.body(toCsv(rows), 200, { 'content-type': 'text/csv; charset=utf-8', ...save })
      : c.body(JSON.stringify(toFeatures(rows, query.get('shapes') === '1')), 200, { 'content-type': 'application/geo+json', ...save })
  })

  app.get('/api/layers/:id', (c) => state.layers.get(c.req.param('id'))?.respond(c.req.raw) ?? c.json({ error: `Unknown layer. Use one of: ${[...state.layers.keys()].join(', ')}.` }, 404))
  app.get('/api/lots/:x{\\d+}/:y{\\d+}', (c) => c.json(state.lots.cell(`${c.req.param('x')}/${c.req.param('y')}`), 200, { 'cache-control': 'max-age=3600' }))
  app.get('/api/lots/near', (c) => {
    const [lng, lat, miles] = ['lng', 'lat', 'miles'].map((k) => Number(c.req.query(k) || NaN)) as [number, number, number]
    if (!(Math.abs(lng) <= 180 && Math.abs(lat) <= 85 && miles > 0 && miles <= 2)) return c.json({ error: 'Give lng, lat, and miles (up to 2).' }, 400)
    const lots = state.lots.near([lng, lat], miles, state.addresses)
    if (c.req.query('format') !== 'csv') return c.json({ count: lots.length, lots })
    return c.body(lotsToCsv(lots), 200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="tax-lots-in-buffer.csv"' })
  })

  app.get('/api/parcel', async (c) => {
    const taxlot = c.req.query('taxlot')?.toUpperCase()
    const lng = Number(c.req.query('lng') ?? NaN), lat = Number(c.req.query('lat') ?? NaN)
    const usable = taxlot !== undefined ? isTaxlot(taxlot) : Math.abs(lng) <= 180 && Math.abs(lat) <= 90
    if (!usable) return c.json({ error: 'Give a taxlot, or lng and lat.' }, 400)
    try {
      const parcel = await (taxlot !== undefined ? parcels.byTaxlot(taxlot) : parcels.at([lng, lat]))
      return parcel ? c.json(parcel, 200, { 'cache-control': 'max-age=3600' }) : c.json({ error: 'No tax lot found there.' }, 404)
    } catch {
      return c.json({ error: 'The city’s map server did not answer.' }, 502)
    }
  })
  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))
  return app
}

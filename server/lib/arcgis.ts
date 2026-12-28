import type { Geometry } from 'geojson'
import type { LngLat } from '../../shared/types.ts'
import { getJson, mapLimit } from './http.ts'

export const CITY = 'https://services5.arcgis.com/JisFYcK2mIVg9ueP/arcgis/rest/services'
export const COUNTY = 'https://services1.arcgis.com/znO8Hz1SuVVohYhZ/ArcGIS/rest/services'
/** The public description page of one dataset, for people who want the original. */
export const datasetPage = (item: string): string => `https://www.arcgis.com/home/item.html?id=${item}`

type Attrs = Record<string, unknown>
export interface Row<A> { a: A; point?: LngLat; shape?: Geometry }

interface EsriGeometry {
  x?: number; y?: number
  points?: LngLat[]; paths?: LngLat[][]; rings?: LngLat[][]
}
interface EsriResponse {
  error?: { code: number; message: string }
  count?: number
  features?: { attributes: Attrs; geometry?: EsriGeometry; centroid?: { x: number; y: number } }[]
}

export interface QueryOptions {
  where: string
  fields: string[]
  /** 'point' = point geometry or polygon centroid; 'shape' = the full outline, simplified. */
  geometry: 'none' | 'point' | 'centroid' | 'shape'
  pageSize?: number
  extra?: Record<string, string>
}

async function request(layer: string, params: Record<string, string>): Promise<EsriResponse> {
  const res = await getJson<EsriResponse>(`${layer}/query?${new URLSearchParams({ f: 'json', ...params })}`)
  // ArcGIS reports failures as HTTP 200 with an error body.
  if (res.error) throw new Error(`ArcGIS ${res.error.code}: ${res.error.message}`)
  return res
}

/** Read every matching row: count first, then fetch the pages in parallel. */
export async function queryAll<A>(layer: string, opts: QueryOptions): Promise<Row<A>[]> {
  const { count = 0 } = await request(layer, { where: opts.where, returnCountOnly: 'true', ...opts.extra })
  const pageSize = opts.pageSize ?? 2000
  const offsets = Array.from({ length: Math.ceil(count / pageSize) }, (_, i) => i * pageSize)
  const pages = await mapLimit(offsets, 6, (offset) => queryPage<A>(layer, opts, offset, pageSize))
  return pages.flat()
}

export async function queryPage<A>(layer: string, opts: QueryOptions, offset = 0, limit = 1): Promise<Row<A>[]> {
  const res = await request(layer, {
    where: opts.where,
    outFields: opts.fields.join(','),
    returnGeometry: String(opts.geometry === 'point' || opts.geometry === 'shape'),
    ...(opts.geometry === 'centroid' && { returnCentroid: 'true' }),
    ...(opts.geometry === 'shape' && { maxAllowableOffset: '0.00001' }),
    outSR: '4326',
    geometryPrecision: '6',
    orderByFields: 'OBJECTID',
    resultOffset: String(offset),
    resultRecordCount: String(limit),
    ...opts.extra,
  })
  return (res.features ?? []).map((f) => {
    const row: Row<A> = { a: f.attributes as A }
    if (f.centroid) row.point = round([f.centroid.x, f.centroid.y])
    else if (typeof f.geometry?.x === 'number' && typeof f.geometry.y === 'number') row.point = round([f.geometry.x, f.geometry.y])
    if (opts.geometry === 'shape' && f.geometry) row.shape = toGeoJson(f.geometry)
    return row
  })
}

export function toGeoJson(g: EsriGeometry): Geometry | undefined {
  if (g.paths?.length) return { type: 'MultiLineString', coordinates: g.paths }
  if (g.points?.length) return { type: 'MultiPoint', coordinates: g.points }
  if (g.rings?.length) return ringsToPolygons(g.rings)
  if (typeof g.x === 'number' && typeof g.y === 'number') return { type: 'Point', coordinates: [g.x, g.y] }
  return undefined
}

/** Esri lists rings flat: clockwise = outer, counter-clockwise = hole in a preceding outer ring. */
function ringsToPolygons(rings: LngLat[][]): Geometry {
  const polygons: LngLat[][][] = []
  for (const ring of rings) {
    const last = polygons.at(-1)
    if (signedArea(ring) <= 0 || !last) polygons.push([ring])
    else last.push(ring)
  }
  return { type: 'MultiPolygon', coordinates: polygons }
}

/** Positive = counter-clockwise. */
export function signedArea(ring: LngLat[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]!
    const [x2, y2] = ring[(i + 1) % ring.length]!
    sum += x1 * y2 - x2 * y1
  }
  return sum / 2
}

const round = ([x, y]: LngLat): LngLat => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6]

/** Date literal for a `where` clause, N months back. */
export const monthsAgo = (n: number, now = new Date()): string =>
  `DATE '${new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, now.getUTCDate())).toISOString().slice(0, 10)}'`

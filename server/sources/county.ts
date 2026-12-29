import type { Geometry } from 'geojson'
import { anchor, inPolygon } from '../../shared/geo.ts'
import type { LngLat } from '../../shared/types.ts'
import { COUNTY, datasetPage, queryAll } from '../lib/arcgis.ts'
import { isoDay } from '../lib/text.ts'
import { scrubTitle } from '../privacy.ts'
import { ROAD_PLAN } from '../road-plan.ts'
import type { PublicOwner } from './city.ts'
import { defineSource } from './source.ts'
import { ugb } from './growth.ts'

/** Deschutes County looks after the land outside Bend's urban growth boundary, so the city's data stops there. */
const AROUND_BEND = { geometry: '-121.5,43.85,-121.1,44.2', geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects' }

/** A park or school just outside the boundary. */
export interface PlaceRow { owner: PublicOwner; name: string; address?: string; taxlots: string[]; shape: Geometry }

const PARK_DISTRICT = `OPERATOR LIKE 'BEND PARK%'`

/** One lot arrives per row, and a park can cover several. */
export function mergePlaces(rows: PlaceRow[]): PlaceRow[] {
  const byName = new Map<string, PlaceRow>()
  for (const r of rows) {
    const known = byName.get(r.name)
    if (!known) { byName.set(r.name, r); continue }
    const parts = [known.shape, r.shape].flatMap((g) => (g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : []))
    byName.set(r.name, { ...known, address: known.address ?? r.address, taxlots: [...new Set([...known.taxlots, ...r.taxlots])], shape: { type: 'MultiPolygon', coordinates: parts } })
  }
  return [...byName.values()]
}

export const outsidePlaces = defineSource<PlaceRow>({
  id: 'outside-places', label: 'Parks and schools outside the UGB (Deschutes County)', url: datasetPage('8b9b22501a2d4d70b8f1b0d61c2277ae'), ttlMinutes: 7 * 24 * 60,
  async fetch() {
    const [boundary, parks, schools] = await Promise.all([
      ugb.fetch(),
      queryAll<{ NAME: string | null; ADDRESS: string | null; TAXLOT: string | null }>(`${COUNTY}/Parks/FeatureServer/0`, { where: PARK_DISTRICT, fields: ['NAME', 'ADDRESS', 'TAXLOT'], geometry: 'shape', extra: AROUND_BEND }),
      queryAll<{ MAP_LABEL: string | null; ADDRESS: string | null }>(`${COUNTY}/Schools/FeatureServer/0`, { where: '1=1', fields: ['MAP_LABEL', 'ADDRESS'], geometry: 'point', extra: AROUND_BEND }),
    ])
    if (!boundary.length || !parks.length || !schools.length) throw new Error('The county returned no boundary, parks or schools')
    const outside = (p: LngLat | undefined): p is LngLat => p !== undefined && !boundary.some((b) => inPolygon(p, b.shape))
    const campuses = await Promise.all(schools.filter((s) => s.a.MAP_LABEL && outside(s.point)).map(async ({ a, point }) => {
      // Schools are only points, so use the lot each one stands on.
      const [lot] = await queryAll<{ TAXLOT: string }>(`${COUNTY}/Taxlots/FeatureServer/0`, { where: '1=1', fields: ['TAXLOT'], geometry: 'shape', extra: { geometry: point!.join(','), geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects' } })
      return lot?.shape ? [{ owner: 'schools' as const, name: a.MAP_LABEL!.trim(), address: a.ADDRESS?.trim() || undefined, taxlots: [lot.a.TAXLOT], shape: lot.shape }] : []
    }))
    return mergePlaces([
      ...parks.flatMap(({ a, shape }) => (a.NAME && shape && outside(anchor(shape)) ? [{ owner: 'parks' as const, name: a.NAME.trim(), address: a.ADDRESS?.trim() || undefined, taxlots: a.TAXLOT ? [a.TAXLOT.trim()] : [], shape }] : [])),
      ...campuses.flat(),
    ])
  },
})

export interface CountyRow { number: string; type: string; title: string | null; status: string; filed?: string; address: string | null; taxlot: string; owner: PublicOwner; place: string; url: string; point: LngLat }

/** Event licenses, tracking files and other agencies' sign-offs are paperwork, not projects. */
const PAPERWORK = /sign-off|temporary use|track/i

export const countyFilings = defineSource<CountyRow>({
  id: 'county-filings', label: 'Deschutes County land use applications at parks and schools', url: 'https://maps.deschutes.org/arcgis/rest/services/CDDDepartment/ActiveLandUsePermits/MapServer/0', ttlMinutes: 6 * 60,
  async fetch() {
    // Only lots of parks and schools are asked for, so neighbors' applications never reach us.
    const lots = new Map((await outsidePlaces.fetch()).flatMap((p) => p.taxlots.map((t) => [t, p] as const)))
    const rows = await queryAll<{ permitID: string; permitType: string | null; request: string | null; status: string | null; submitDate: number | null; situsAddress: string | null; mapTaxLot: string; URL_LINK: string | null }>(
      'https://maps.deschutes.org/arcgis/rest/services/CDDDepartment/ActiveLandUsePermits/MapServer/0', {
        where: `mapTaxLot IN (${[...lots.keys()].map((t) => `'${t.replace(/\W/g, '')}'`).join(',')})`,
        fields: ['permitID', 'permitType', 'request', 'status', 'submitDate', 'situsAddress', 'mapTaxLot', 'URL_LINK'], geometry: 'point', pageSize: 1000, extra: { orderByFields: 'permitID' },
      })
    return rows.flatMap(({ a, point }) => {
      const place = lots.get(a.mapTaxLot)
      if (!place || !point || a.status === 'Expired' || PAPERWORK.test(`${a.permitType} ${a.permitID}`) || !a.URL_LINK?.startsWith('https://')) return []
      return [{
        number: a.permitID, type: a.permitType ?? 'Land use application', title: scrubTitle(a.request, a.permitType ?? ''), status: a.status ?? 'Active', filed: isoDay(a.submitDate),
        address: a.situsAddress, taxlot: a.mapTaxLot, owner: place.owner, place: place.name, url: a.URL_LINK, point,
      }]
    })
  },
})

export interface RoadRow { name: string; type: string; year: string; point: LngLat; shape?: Geometry; paved?: string }

/** Close enough to matter to Bend: roughly Tumalo to the Lava Lands turnoff. Redmond, Sisters and Sunriver have their own. */
const NEAR_BEND = { ...AROUND_BEND, geometry: '-121.45,43.93,-121.12,44.18' }

/** The county keeps a project on its map after the work is done, so its pavement and finished lists say what to drop. */
export function openRoads(rows: Omit<RoadRow, 'paved'>[], finished: string[], paving: { name: string; status: string; date?: string }[], year: number): RoadRow[] {
  const done = new Set(finished.map((n) => n.trim()))
  return rows.flatMap((r) => {
    const road = r.name.split(':')[0]!.trim(), parts = paving.filter((p) => p.name.trim() === road)
    const paved = parts.length > 0 && parts.every((p) => p.status === 'COMPLETE') ? parts.map((p) => p.date).filter(Boolean).at(-1) ?? 'yes' : undefined
    const repavingOnly = /pavement/i.test(r.type)
    if (done.has(r.name) || (paved && repavingOnly) || (Number(r.year) < year && !(r.name in ROAD_PLAN))) return []
    return [{ ...r, ...(paved && { paved }) }]
  })
}

export const countyRoads = defineSource<RoadRow>({
  id: 'county-roads', label: 'Deschutes County road projects', url: 'https://experience.arcgis.com/experience/b1012a0072794c8d85031d0df871088c', ttlMinutes: 24 * 60,
  async fetch() {
    const points = (layer: string) => queryAll<{ PROJ_NAME: string; TYPE: string; CIP_YEAR: string }>(`${COUNTY}/${layer}/FeatureServer/0`, { where: '1=1', fields: ['PROJ_NAME', 'TYPE', 'CIP_YEAR'], geometry: 'point', extra: NEAR_BEND })
    const outlines = (layer: string) => queryAll<{ NAME: string }>(`${COUNTY}/${layer}`, { where: '1=1', fields: ['NAME'], geometry: 'shape', extra: NEAR_BEND })
    const [system, pavement, bridges, systemShapes, pavementShapes, finished, paving] = await Promise.all([
      points('TransSystem_Points'), points('PavementPreserv_Points'), points('Bridges_Point'),
      outlines('TransSystem_Buffer/FeatureServer/9'), outlines('PavementPreserv_Buffer/FeatureServer/11'),
      queryAll<{ Name: string }>(`${COUNTY}/Completed_Polygon/FeatureServer/0`, { where: '1=1', fields: ['Name'], geometry: 'none' }),
      queryAll<{ NAME: string; STATUS: string; STATUSDATE: string | null }>(`${COUNTY}/ALL_Pavement_Work_2026/FeatureServer/0`, { where: `TREATMENT='PAVING'`, fields: ['NAME', 'STATUS', 'STATUSDATE'], geometry: 'none' }),
    ])
    if (!pavement.length) throw new Error('The county returned no road projects')
    const shapes = new Map([...systemShapes, ...pavementShapes].map((s) => [s.a.NAME, s.shape]))
    const rows = [...system, ...pavement, ...bridges].flatMap(({ a, point }) => (point ? [{ name: a.PROJ_NAME.trim(), type: a.TYPE, year: a.CIP_YEAR, point, shape: shapes.get(a.PROJ_NAME) }] : []))
    return openRoads(rows, finished.map((f) => f.a.Name), paving.map(({ a }) => ({ name: a.NAME, status: a.STATUS, date: a.STATUSDATE?.trim() || undefined })), new Date().getFullYear())
  },
})

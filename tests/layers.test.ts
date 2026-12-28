import { describe, expect, it } from 'vitest'
import { createApp, State } from '../server/app.ts'
import { LotIndex } from '../server/lots.ts'
import type { LotRow } from '../server/sources/city.ts'
import { gridCells, milesBetween, milesToShape } from '../shared/geo.ts'
import { lotSize, splitTaxlot, zoneGroup } from '../shared/layers.ts'
import type { LngLat } from '../shared/types.ts'

const square = (lng: number, lat: number, size = 0.001) => ({ type: 'Polygon' as const, coordinates: [[[lng, lat], [lng + size, lat], [lng + size, lat + size], [lng, lat + size], [lng, lat]]] })
const rows: LotRow[] = [
  { lot: '171232DB02301', acres: 0.2, shape: square(-121.31, 44.05) },
  { lot: '171232DB02400', shape: square(-121.305, 44.05) },
  { lot: '171205A000100', acres: 90, shape: square(-121.25, 44.1, 0.05) },
]
const inside: LngLat = [-121.3095, 44.0505]

describe('distance to a lot', () => {
  it('is zero inside and measured to the nearest edge outside', () => {
    expect(milesToShape(inside, square(-121.31, 44.05))).toBe(0)
    const east: LngLat = [-121.3, 44.0505]
    expect(milesToShape(east, square(-121.31, 44.05))).toBeCloseTo(milesBetween(east, [-121.309, 44.0505]), 4)
  })
})

describe('lot index', () => {
  const index = new LotIndex(rows)
  it('lists lots touching a buffer, nearest first, with their addresses', () => {
    expect(index.near(inside, 0.1, [['1 NW WALL ST', '171232DB02301', 0, 0]]).map((l) => [l.taxlot, l.feet, l.addresses])).toEqual([['171232DB02301', 0, ['1 NW WALL ST']]])
    expect(index.near(inside, 0.3, []).map((l) => l.taxlot)).toEqual(['171232DB02301', '171232DB02400'])
  })
  it('files a big lot under every tile it crosses, with one id', () => {
    const keys = gridCells([[-121.25, 44.1], [-121.2, 44.15]])
    expect(keys.length).toBeGreaterThan(4)
    expect(new Set(keys.flatMap((k) => index.cell(k).features.map((f) => f.id)))).toEqual(new Set([2]))
  })
})

it('reads tax lot numbers, sizes and zones', () => {
  expect(splitTaxlot('171232DB02301')).toEqual({ map: '171232DB', num: '02301' })
  expect([lotSize(0.138), lotSize(1.25), lotSize(90)]).toEqual(['6,010 sq ft', '1.3 acres', '90 acres'])
  expect(['RS', 'CB', 'PO', 'ME', 'IL', 'PF', 'UAR10'].map(zoneGroup)).toEqual(['homes', 'shops', 'shops', 'mixed', 'industry', 'public', 'future'])
})

describe('layer endpoints', () => {
  const state = new State()
  state.setLots(rows)
  state.setZoning([{ zone: 'RS', shape: square(-121.31, 44.05) }])
  const app = createApp(state, () => [])
  it('serves whole layers and lot tiles', async () => {
    expect((await (await app.request('/api/layers/zoning')).json() as { features: { properties: object }[] }).features[0]!.properties).toEqual({ zone: 'RS', color: '#f5c518' })
    expect((await app.request('/api/layers/nope')).status).toBe(404)
    const tile = await (await app.request(`/api/lots/${gridCells([inside, inside])[0]}`)).json() as { features: { properties: { num: string } }[] }
    expect(tile.features.map((f) => f.properties.num)).toContain('02301')
  })
  it('downloads the lots in a buffer and rejects bad ones', async () => {
    const res = await app.request(`/api/lots/near?lng=${inside[0]}&lat=${inside[1]}&miles=0.1&format=csv`)
    expect((await res.text()).trim().split('\r\n')).toHaveLength(2)
    for (const q of ['', 'lng=-121&lat=44&miles=50', 'lng=x&lat=44&miles=1']) expect((await app.request(`/api/lots/near?${q}`)).status, q).toBe(400)
  })
})

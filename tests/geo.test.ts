import { expect, it } from 'vitest'
import { toGeoJson } from '../server/lib/arcgis.ts'
import { anchor, inPolygon, milesBetween } from '../shared/geo.ts'
import type { LngLat } from '../shared/types.ts'

const outer: LngLat[] = [[0, 0], [0, 4], [4, 4], [4, 0], [0, 0]] // clockwise
const hole: LngLat[] = [[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]] // counter-clockwise
const second: LngLat[] = [[10, 0], [10, 1], [11, 1], [11, 0], [10, 0]]

it('turns flat Esri rings into polygons with holes', () => {
  const g = toGeoJson({ rings: [outer, hole, second] })!
  expect(g).toEqual({ type: 'MultiPolygon', coordinates: [[outer, hole], [second]] })
  expect(inPolygon([3, 3], g)).toBe(true)
  expect(inPolygon([1.5, 1.5], g)).toBe(false)
})
it('anchors on the shape itself', () => {
  expect(anchor({ type: 'MultiLineString', coordinates: [[[0, 0], [1, 5], [10, 0]]] })).toEqual([1, 5])
})
it('measures miles', () => {
  expect(milesBetween([-121.3153, 44.0582], [-121.3153, 44.0727])).toBeCloseTo(1, 1)
})

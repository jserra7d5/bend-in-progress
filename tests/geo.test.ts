import { expect, it } from 'vitest'
import { toGeoJson } from '../server/lib/arcgis.ts'
import { anchor, inPolygon, joinLines, labelPlaces, labelSpot, milesBetween } from '../shared/geo.ts'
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

it('joins blocks of a street end to end, whichever way each was drawn', () => {
  expect(joinLines([[[0, 0], [1, 0]], [[2, 0], [1, 0]], [[2, 0], [3, 0]], [[9, 9], [8, 9]]])).toEqual([[[3, 0], [2, 0], [1, 0], [0, 0]], [[8, 9], [9, 9]]])
})

it('puts a label in the roomy part of an area, from the zoom where it fits', () => {
  // A thin strip with a wide block at its east end.
  const flag: LngLat[] = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 0.1], [0, 0.1], [0, 0]]
  const shape = { type: 'Polygon' as const, coordinates: [flag] }
  const spot = labelSpot(shape, 80, 40)!
  expect(spot.point[0]).toBeGreaterThan(1)
  // One degree is 512 / 360 pixels at zoom 0, so 80 pixels need about 2^5.8 times that.
  expect(spot.zoom).toBeGreaterThan(5.7)
  expect(spot.zoom).toBeLessThan(6.1)
  expect(labelSpot(shape, 160, 80)!.zoom).toBeCloseTo(spot.zoom + 1)
})

it('finds other places for a lot number, all inside the lot', () => {
  // An L: a tall west arm and a short south arm. At zoom 9.5 a degree is about 1,030 pixels.
  const lot = { type: 'Polygon' as const, coordinates: [[[0, 0], [1, 0], [1, 0.4], [0.4, 0.4], [0.4, 1], [0, 1], [0, 0]]] }
  const [north, south, west, east] = labelPlaces(lot, 200, 60, 9.5)
  expect(north![1]).toBeGreaterThan(0.9)
  expect(north![0]).toBeLessThan(0.4)
  expect(south![1]).toBeLessThan(0.1)
  expect(west![0]).toBeLessThan(0.2)
  expect(east![0]).toBeGreaterThan(0.8)
  expect(east![1]).toBeLessThan(0.4)
  expect(labelPlaces(lot, 2000, 60, 9.5)).toEqual([])
})

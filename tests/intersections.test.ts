import type { Geometry } from 'geojson'
import { expect, it } from 'vitest'
import { Corners, isIntersection } from '../server/intersections.ts'

const line = (...coordinates: [number, number][]): Geometry => ({ type: 'LineString', coordinates })
const corners = new Corners([
  { name: 'NW Wall St', shape: line([-121.31, 44.05], [-121.31, 44.06]) },
  { name: 'NW Greenwood Ave', shape: line([-121.31, 44.06], [-121.3, 44.06]) },
  // A divided road crosses twice within a few yards; a loop comes back far away.
  { name: 'NE 3rd St', shape: line([-121.3, 44.06], [-121.2999, 44.0601], [-121.29, 44.09]) },
  { name: 'NW Greenwood Ave', shape: line([-121.2999, 44.0601], [-121.29, 44.09]) },
  { name: 'Hwy 20 Onramp', shape: line([-121.31, 44.05], [-121.2, 44.05]) },
])
const labels = (q: string) => corners.search(q, 9).map((h) => h.label)

it('finds where two streets meet, in either order and however it is typed', () => {
  for (const q of ['wall & greenwood', 'Greenwood Avenue and Wall Street', 'wall/greenwood', 'NW Wall St at NW Greenwood']) expect(labels(q), q).toHaveLength(1)
  expect(corners.search('wall and greenwood', 5)[0]).toMatchObject({ type: 'intersection', label: 'NW Wall St & NW Greenwood Ave', point: [-121.31, 44.06] })
  expect(labels('wall & third')).toEqual([])
})
it('counts a divided road once and a loop twice', () => {
  expect(corners.search('third & greenwood', 5).map((h) => h.detail)).toEqual(['Street intersection, 1 of 2', 'Street intersection, 2 of 2'])
})
it('leaves ramps out, and ordinary addresses alone', () => {
  expect(labels('wall & hwy 20')).toEqual([])
  expect(isIntersection('710 NW Wall St')).toBe(false)
})

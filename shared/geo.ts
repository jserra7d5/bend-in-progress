import type { Geometry, Position } from 'geojson'
import type { LngLat } from './types.ts'

const RAD = Math.PI / 180
const EARTH_MILES = 3958.8

export function milesBetween([lng1, lat1]: LngLat, [lng2, lat2]: LngLat): number {
  const h = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2
    + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lng2 - lng1) * RAD) / 2) ** 2
  return 2 * EARTH_MILES * Math.asin(Math.sqrt(h))
}

/** Every vertex of a geometry, flattened. */
export function vertices(g: Geometry): LngLat[] {
  if (g.type === 'GeometryCollection') return g.geometries.flatMap(vertices)
  const depth = { Point: 0, MultiPoint: 1, LineString: 1, MultiLineString: 2, Polygon: 2, MultiPolygon: 3 }[g.type]
  return (depth === 0 ? [g.coordinates] : (g.coordinates as Position[]).flat(depth - 1)) as LngLat[]
}

export function bounds(points: LngLat[]): [LngLat, LngLat] | undefined {
  if (!points.length) return undefined
  let [w, s] = points[0]!, [e, n] = points[0]!
  for (const [x, y] of points) {
    w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y)
  }
  return [[w, s], [e, n]]
}

/** A point that sits on the shape: the vertex nearest the middle for lines, the ring average for areas. */
export function anchor(g: Geometry): LngLat | undefined {
  const pts = vertices(g)
  const box = bounds(pts)
  if (!box) return undefined
  const mid: LngLat = [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2]
  if ((g.type === 'MultiPolygon' || g.type === 'Polygon') && inPolygon(mid, g)) return mid
  return pts.reduce((best, p) => (milesBetween(p, mid) < milesBetween(best, mid) ? p : best))
}

export function inPolygon(p: LngLat, g: Geometry): boolean {
  if (g.type === 'Polygon') return inRings(p, g.coordinates as LngLat[][])
  if (g.type === 'MultiPolygon') return g.coordinates.some((rings) => inRings(p, rings as LngLat[][]))
  return false
}

function inRings([x, y]: LngLat, rings: LngLat[][]): boolean {
  let inside = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

/** Distance to the nearest edge of an area; 0 when the point is inside it. */
export function milesToShape(p: LngLat, g: Geometry): number {
  if (inPolygon(p, g)) return 0
  // Flat math in miles around the point is accurate to well under a foot at city scale.
  const ky = EARTH_MILES * RAD, kx = ky * Math.cos(p[1] * RAD)
  const rings = (g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []) as LngLat[][]
  let best = Infinity
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const ax = (ring[i - 1]![0] - p[0]) * kx, ay = (ring[i - 1]![1] - p[1]) * ky
      const dx = (ring[i]![0] - p[0]) * kx - ax, dy = (ring[i]![1] - p[1]) * ky - ay
      const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy))
    }
  }
  return best
}

const GRID = 2 ** 14
const column = (lng: number) => Math.floor(((lng + 180) / 360) * GRID)
const row = (lat: number) => Math.floor(((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * GRID)

/** Zoom-14 map tiles touched by a box, as "x/y". Tax lots are loaded in these pieces. */
export function gridCells([[w, s], [e, n]]: [LngLat, LngLat]): string[] {
  const out: string[] = []
  for (let x = column(w); x <= column(e); x++) for (let y = row(n); y <= row(s); y++) out.push(`${x}/${y}`)
  return out
}

/** Join lines that share an end, whichever way each was drawn, into the longest runs a simple walk finds. */
export function joinLines(lines: LngLat[][]): LngLat[][] {
  const key = (p: LngLat) => p.map((n) => n.toFixed(5)).join()
  const at = new Map<string, number[]>()
  lines.forEach((l, i) => { for (const end of [l[0]!, l.at(-1)!]) at.set(key(end), [...(at.get(key(end)) ?? []), i]) })
  const used = new Set<number>()
  const extend = (run: LngLat[]) => {
    for (;;) {
      const end = key(run.at(-1)!), next = at.get(end)!.find((i) => !used.has(i))
      if (next === undefined) return run
      used.add(next)
      run.push(...(key(lines[next]![0]!) === end ? lines[next]! : [...lines[next]!].reverse()).slice(1))
    }
  }
  return lines.flatMap((l, i) => {
    if (used.has(i)) return []
    used.add(i)
    return [extend(extend([...l]).reverse())]
  })
}

/**
 * Where a label of this size (screen pixels) best fits inside an area, and the map zoom from which it does.
 * Only the label's middle row and column are measured, so its corners may poke out a little.
 */
export function labelSpot(g: Geometry, width: number, height: number): { point: LngLat; zoom: number } | undefined {
  const box = bounds(vertices(g))
  if (!box) return undefined
  const [[w, s], [e, n]] = box, steps = 24, squash = Math.cos(((s + n) / 2) * RAD)
  const edges = ((g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []) as LngLat[][])
    .flatMap((ring) => ring.slice(1).map((b, i) => [ring[i]!, b] as const))
  /** Distance from p to the nearest edge straight along one axis (0: east-west, 1: north-south). */
  const clear = (p: LngLat, axis: 0 | 1) => {
    const across = axis === 0 ? 1 : 0
    let best = Infinity
    for (const [a, b] of edges) {
      if (a[across] > p[across] === b[across] > p[across]) continue
      best = Math.min(best, Math.abs(a[axis] + ((p[across] - a[across]) * (b[axis] - a[axis])) / (b[across] - a[across]) - p[axis]))
    }
    return best
  }
  let point: LngLat | undefined, room = 0
  for (let i = 1; i < steps; i++) for (let j = 1; j < steps; j++) {
    const p: LngLat = [w + ((e - w) * i) / steps, s + ((n - s) * j) / steps]
    if (!inPolygon(p, g)) continue
    const fits = Math.min((2 * clear(p, 0)) / width, (2 * clear(p, 1)) / squash / height)
    if (fits > room) { room = fits; point = p }
  }
  // The whole world is 512 pixels wide at zoom 0.
  return point && { point, zoom: Math.log2(360 / 512 / room) }
}

/**
 * Other spots inside a lot where a label of this size (screen pixels) would fit at this map zoom:
 * the furthest north, south, west and east of them. Empty when the lot has no room to spare.
 */
export function labelPlaces(g: Geometry, width: number, height: number, zoom: number): LngLat[] {
  const box = bounds(vertices(g))
  if (!box) return []
  const [[w, s], [e, n]] = box, degrees = 360 / 512 / 2 ** zoom
  const halfW = (width / 2) * degrees, halfH = (height / 2) * degrees * Math.cos(((s + n) / 2) * RAD)
  if (e - w < 2 * halfW || n - s < 2 * halfH) return []
  const steps = 14, fits: LngLat[] = []
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) {
    const x = w + halfW + ((e - w - 2 * halfW) * i) / steps, y = s + halfH + ((n - s - 2 * halfH) * j) / steps
    // Nudged in a hair, because a corner exactly on the line can count as outside.
    if ([-0.98, 0, 0.98].every((dx) => [-0.98, 0.98].every((dy) => inPolygon([x + dx * halfW, y + dy * halfH], g)))) fits.push([x, y])
  }
  if (!fits.length) return []
  const most = (rank: (p: LngLat) => number) => fits.reduce((best, p) => (rank(p) > rank(best) ? p : best))
  return [most((p) => p[1]), most((p) => -p[1]), most((p) => -p[0]), most((p) => p[0])]
}

/** Land area of a shape, close enough for areas the size of a park. */
export function shapeAcres(g: Geometry): number {
  const polygons = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  const feet = 364_800
  return polygons.reduce((sum, rings) => sum + rings.reduce((part, ring, i) => {
    const squash = Math.cos(ring[0]![1]! * RAD), [x0, y0] = ring[0]!
    const twice = ring.reduce((a, p, k) => { const q = ring[(k + 1) % ring.length]!; return a + ((p[0]! - x0!) * (q[1]! - y0!) - (q[0]! - x0!) * (p[1]! - y0!)) }, 0)
    return part + (i ? -1 : 1) * (Math.abs(twice) / 2) * feet * feet * squash / 43_560
  }, 0), 0)
}

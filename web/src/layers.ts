import { computed, effect, type Signal, signal } from '@preact/signals'
import type { Feature, FeatureCollection, Point } from 'geojson'
import { districtAt } from '../../shared/filter.ts'
import { anchor, gridCells, inPolygon, joinLines, labelPlaces, labelSpot, milesBetween } from '../../shared/geo.ts'
import { AREA_LAYERS, type AreaLayerId, LAYERS, type LayerId } from '../../shared/layers.ts'
import type { AreaInfo, LngLat } from '../../shared/types.ts'
import { fetchJson, layers, place, PROJECT_NAME_ZOOM, selectedArea, viewBounds, visible, zoom } from './state.ts'

/** One strong colour each, none of them used by project pins. Dark or white edges keep them clear on photos. */
export const LAYER_STYLE: Record<LayerId, { label: string; hint: string; color: string }> = {
  streets: { label: 'Street names', hint: '', color: '#17221e' },
  lots: { label: 'Tax lots', hint: 'With tax lot numbers', color: '#d6006c' },
  districts: { label: 'Neighborhood districts', hint: '', color: '#ffb000' },
  zoning: { label: 'Zoning', hint: 'What each area may be used for', color: '#f5c518' },
  'city-limits': { label: 'City limits', hint: '', color: '#ffffff' },
  ugb: { label: 'Urban growth boundary (UGB)', hint: 'Where Bend may grow', color: '#00cdf2' },
  expansion: { label: 'UGB expansion areas', hint: 'Added since 2016', color: '#a5e000' },
  considered: { label: 'Considered for expansion', hint: 'Sites offered to the city in 2024', color: '#00d49a' },
  places: { label: 'Parks and schools outside the UGB', hint: '', color: '#ff9d7a' },
}
/** How the outlines are drawn. `dash` is in line widths, as MapLibre counts it. */
export const AREA_DRAW: Record<AreaLayerId, { edge: string; width: number; fill: number; dash?: [number, number] }> = {
  places: { edge: '#4d1c08', width: 2.5, fill: 0.3 },
  expansion: { edge: '#26330a', width: 2.5, fill: 0.24 },
  considered: { edge: '#063b2c', width: 3, fill: 0.3, dash: [2.5, 1.5] },
  'city-limits': { edge: '#17130a', width: 1.8, fill: 0, dash: [4, 2.5] },
  ugb: { edge: '#07313a', width: 7, fill: 0 },
}
export const BUFFER_COLOR = '#16207a'
/** The searched or clicked spot: a dot from afar, and its lot's outline once that is big enough to see. No pin or layer is this blue. */
export const PLACE_COLOR = '#0a7cff'
export const PLACE_OUTLINE_ZOOM = 15.5
/** Lots are too small to read, and too many to draw, further out than this. */
export const LOT_ZOOM = 14
/** Close enough for a lot number to fit inside a typical city lot. */
export const LOT_NUMBER_ZOOM = 15.7

export const NOTHING: FeatureCollection = { type: 'FeatureCollection', features: [] }
/** The plain map's own pictures already have street names on them. */
export const plainMap = signal(false)
/** Bumped to ask the map to move in until tax lots show. */
export const zoomToLots = signal(0)
/** Close in, a click inside a master plan means the tax lot; the plan opens from its pin. */
export const lotsShown = (): boolean => layers.peek().has('lots') && zoom.peek() >= LOT_ZOOM
export const lotsTooFar = computed(() => layers.value.has('lots') && zoom.value < LOT_ZOOM)
export const lotNumbersTooFar = computed(() => layers.value.has('lots') && zoom.value < LOT_NUMBER_ZOOM)
export const failed = signal<ReadonlySet<LayerId>>(new Set())
const mark = (id: LayerId, bad: boolean) => {
  if (failed.peek().has(id) === bad) return
  const next = new Set(failed.peek())
  if (bad) next.add(id); else next.delete(id)
  failed.value = next
}

export const layerData = Object.fromEntries(LAYERS.map((id) => [id, signal(NOTHING)])) as Record<LayerId, Signal<FeatureCollection>>

const asked = new Set<LayerId>()
async function loadWhole(id: Exclude<LayerId, 'lots'>): Promise<void> {
  if (asked.has(id)) return
  asked.add(id)
  try { layerData[id].value = await fetchJson<FeatureCollection>(`/api/layers/${id}`); mark(id, false) }
  catch { asked.delete(id); mark(id, true) }
}

const cells = new Map<string, Promise<FeatureCollection>>()
function loadCell(key: string): Promise<FeatureCollection> {
  let cell = cells.get(key)
  if (!cell) {
    cell = fetchJson<FeatureCollection>(`/api/lots/${key}`)
    cells.set(key, cell)
    cell.catch(() => cells.delete(key))
  }
  return cell
}

/** Fetch what the switched-on layers need. Returns a stop function. */
export function startLayers(): () => void {
  let shown = ''
  const stops = [
    effect(() => {
      for (const id of LAYERS) if (id !== 'lots' && layers.value.has(id)) void loadWhole(id)
      // The place panel names the district even when the layer is off.
      if (place.value) void loadWhole('districts')
    }),
    effect(() => {
      const box = viewBounds.value
      if (!box || !layers.value.has('lots') || zoom.value < LOT_ZOOM) return
      const keys = gridCells(box), want = keys.join()
      if (want === shown) return
      shown = want
      void Promise.allSettled(keys.map(loadCell)).then((got) => {
        if (shown !== want) return
        const seen = new Map<string | number, Feature>()
        for (const g of got) if (g.status === 'fulfilled') for (const f of g.value.features) seen.set(f.id!, f)
        const bad = got.some((g) => g.status === 'rejected')
        if (bad) shown = ''
        mark('lots', bad)
        layerData.lots.value = { type: 'FeatureCollection', features: [...seen.values()] }
      })
    }),
  ]
  return () => stops.forEach((stop) => stop())
}

/** One label spot per area, so a name isn't repeated in every map tile. */
export const labelPoints = (areas: FeatureCollection): FeatureCollection => ({
  type: 'FeatureCollection',
  features: areas.features.flatMap((f): Feature[] => {
    const at = anchor(f.geometry)
    return at ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: at }, properties: f.properties }] : []
  }),
})

export const placeDistrict = computed(() => {
  const here = place.value
  return here ? districtAt(here.point, layerData.districts.value.features.map((f) => ({ name: String(f.properties?.name), shape: f.geometry }))) : undefined
})

/** Layers whose areas can be opened, topmost first. Everything is inside the city limits and UGB, so those don't count. */
const OPENS = AREA_LAYERS.filter((id) => AREA_DRAW[id].fill > 0).reverse()
export const areaInfo = (f: Feature): AreaInfo => f.properties as AreaInfo
export const areaKey = (layer: LayerId, id: string): string => `${layer}/${id}`

/** The area drawn under a point, if its layer is on. */
export function areaAt(point: LngLat): string | undefined {
  for (const layer of OPENS) {
    const hit = layers.peek().has(layer) && layerData[layer].peek().features.find((f) => inPolygon(point, f.geometry))
    if (hit) return areaKey(layer, areaInfo(hit).id)
  }
  return undefined
}

export const openArea = computed(() => {
  const key = selectedArea.value?.key
  const layer = OPENS.find((id) => key?.startsWith(`${id}/`))
  const feature = layer && layerData[layer].value.features.find((f) => areaKey(layer, areaInfo(f).id) === key)
  return feature && { layer, feature }
})

/** Names for the areas that are switched on, in dark shades of their layer's color. */
const INK: Partial<Record<LayerId, string>> = { expansion: '#33470a', considered: '#00533c', places: '#7a2a0c' }
/** Parks and schools are named as close in as projects are, so they don't compete with them. */
const placesNamed = computed(() => zoom.value >= PROJECT_NAME_ZOOM)
export const areaNames = computed((): FeatureCollection => ({
  type: 'FeatureCollection',
  features: OPENS.filter((id) => layers.value.has(id) && (id !== 'places' || placesNamed.value)).flatMap((id) =>
    labelPoints(layerData[id].value).features.map((f) => ({ ...f, properties: { name: areaInfo(f).name, label: areaInfo(f).label ?? '', layer: id, ink: INK[id] } }))),
}))

/** Bend's through streets, longest first, so they win the space when names compete. */
export const mainStreets = computed((): FeatureCollection => {
  const blocks = new Map<string, LngLat[][]>()
  for (const { geometry, properties } of layerData.streets.value.features) {
    if (geometry.type !== 'MultiLineString' || !properties?.main || /ramp/i.test(properties.name)) continue
    blocks.set(properties.name, [...(blocks.get(properties.name) ?? []), ...(geometry.coordinates as LngLat[][])])
  }
  return { type: 'FeatureCollection', features: [...blocks].flatMap(([name, lines]) => joinLines(lines).map((coordinates): Feature => (
    { type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: { name, rank: -coordinates.reduce((sum, p, i) => sum + (i ? milesBetween(coordinates[i - 1]!, p) : 0), 0) } }))) }
})

/** Roughly how wide and tall a name is once wrapped the way the maps wrap it, doubled so it sits comfortably inside and stays off the opening view. */
function textSize(name: string): [width: number, height: number] {
  const lines = name.split(' ').reduce<string[]>((all, word) => {
    const last = all.at(-1)
    return last && last.length + word.length < 12 ? [...all.slice(0, -1), `${last} ${word}`] : [...all, word]
  }, [])
  return [Math.max(...lines.map((l) => l.length)) * 22, lines.length * 46]
}
const districtSpots = computed(() => layerData.districts.value.features.flatMap((f) => {
  const name = String(f.properties?.name), spot = labelSpot(f.geometry, ...textSize(name))
  return spot ? [{ name, ...spot }] : []
}))
/** Neighborhood names, each only once its district is big enough on screen to hold it. */
export const districtNames = computed((): FeatureCollection => ({
  type: 'FeatureCollection',
  features: districtSpots.value.filter((d) => zoom.value >= d.zoom).map((d) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: d.point }, properties: { name: d.name } })),
}))

/** Master plans cover whole neighborhoods, so their names can show a little sooner than other projects'. */
export const PLAN_NAME_ZOOM = 14.7
/** Each master plan's name goes under its pin. */
export const planNames = computed((): FeatureCollection => ({
  type: 'FeatureCollection',
  features: visible.value.flatMap((p) => (p.category === 'plans' ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: p.point }, properties: { name: p.title, label: p.label } }] : [])),
}))

/** How big a lot number is drawn. From zoom 18 the map number goes above it. */
export const LOT_TEXT = { sizes: [LOT_NUMBER_ZOOM, 10, 18, 12.5, 20, 16], fullFrom: 18, lineHeight: 1.1 } as const
function lotText(zoom: number): number {
  const [z0, a, z1, b, z2, c] = LOT_TEXT.sizes
  const between = (t: number, from: number, to: number) => from + (to - from) * Math.min(1, Math.max(0, t))
  return zoom < z1 ? between((zoom - z0) / (z1 - z0), a, b) : between((zoom - z1) / (z2 - z1), b, c)
}
export const LOT_LABEL_ZOOMS = [15, 16, 17, 18, 19] as const
/** About as far as a project's name reaches at the zoom where names start, in degrees. */
const NEAR = { lng: 0.0022, lat: 0.0009 }
const numbersOn = computed(() => layers.value.has('lots') && zoom.value >= LOT_NUMBER_ZOOM - 0.7)

/**
 * A point for each lot's number, with the places inside the lot it may move to when a project's name is in the way.
 * `o15` to `o19` list them for each whole zoom level, the way MapLibre takes them: an anchor, then an offset in text heights.
 */
export const lotNumbers = computed((): FeatureCollection => {
  if (!numbersOn.value) return NOTHING
  const projects = visible.value.map((p) => p.point)
  return { type: 'FeatureCollection', features: labelPoints(layerData.lots.value).features.map((f, i): Feature => {
    const at = (f.geometry as Point).coordinates as LngLat, { num, map } = f.properties as { num: string; map: string }
    const places: Record<string, unknown> = {}
    const crowded = projects.some((p) => Math.abs(p[0] - at[0]) < NEAR.lng && Math.abs(p[1] - at[1]) < NEAR.lat)
    for (const z of LOT_LABEL_ZOOMS) {
      const real = Math.max(z, LOT_NUMBER_ZOOM), size = lotText(real), full = z >= LOT_TEXT.fullFrom && map
      const wide = Math.max(num.length, full ? map.length : 0) * 0.62, tall = (full ? 2 : 1) * LOT_TEXT.lineHeight
      const list: unknown[] = ['center', [0, 0]]
      if (crowded) {
        const em = (512 * 2 ** real) / 360 / size, squash = Math.cos((at[1] * Math.PI) / 180)
        // Each anchor can be used once, so the offset also undoes what that anchor does to the text.
        const undo = [['top', 0, -tall / 2], ['bottom', 0, tall / 2], ['left', -wide / 2, 0], ['right', wide / 2, 0]] as const
        labelPlaces(layerData.lots.value.features[i]!.geometry, wide * size, tall * size, real).forEach(([x, y], n) => {
          const [name, dx, dy] = undo[n]!
          list.push(name, [(x - at[0]) * em + dx, (-(y - at[1]) * em) / squash + dy])
        })
      }
      places[`o${z}`] = list
    }
    return { ...f, properties: { num, map, ...places } }
  }) }
})

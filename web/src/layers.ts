import { computed, effect, type Signal, signal } from '@preact/signals'
import type { Feature, FeatureCollection } from 'geojson'
import { districtAt } from '../../shared/filter.ts'
import { anchor, gridCells, inPolygon, joinLines, labelSpot, milesBetween } from '../../shared/geo.ts'
import { AREA_LAYERS, type AreaLayerId, LAYERS, type LayerId } from '../../shared/layers.ts'
import type { AreaInfo, LngLat } from '../../shared/types.ts'
import { fetchJson, layers, place, selectedArea, viewBounds, visible, zoom } from './state.ts'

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
}
/** How the outlines are drawn. `dash` is in line widths, as MapLibre counts it. */
export const AREA_DRAW: Record<AreaLayerId, { edge: string; width: number; fill: number; dash?: [number, number] }> = {
  expansion: { edge: '#26330a', width: 2.5, fill: 0.24 },
  considered: { edge: '#063b2c', width: 3, fill: 0.3, dash: [2.5, 1.5] },
  'city-limits': { edge: '#17130a', width: 1.8, fill: 0, dash: [4, 2.5] },
  ugb: { edge: '#07313a', width: 7, fill: 0 },
}
export const BUFFER_COLOR = '#16207a'
/** Lots are too small to read, and too many to draw, further out than this. */
export const LOT_ZOOM = 14
/** Close enough for a lot number to fit inside a typical city lot. */
export const LOT_NUMBER_ZOOM = 16.2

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
const INK: Partial<Record<LayerId, string>> = { expansion: '#33470a', considered: '#00533c' }
export const areaNames = computed((): FeatureCollection => ({
  type: 'FeatureCollection',
  features: OPENS.filter((id) => layers.value.has(id)).flatMap((id) =>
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
export const PLAN_NAME_ZOOM = 15
export const PROJECT_NAME_ZOOM = 16
/** Each master plan's name goes under its pin. */
export const planNames = computed((): FeatureCollection => ({
  type: 'FeatureCollection',
  features: visible.value.flatMap((p) => (p.category === 'plans' ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: p.point }, properties: { name: p.title, label: p.label } }] : [])),
}))

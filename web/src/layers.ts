import { computed, effect, signal } from '@preact/signals'
import type { Feature, FeatureCollection } from 'geojson'
import { districtAt } from '../../shared/filter.ts'
import { anchor, gridCells } from '../../shared/geo.ts'
import { LAYERS, type LayerId } from '../../shared/layers.ts'
import { fetchJson, layers, place, viewBounds, zoom } from './state.ts'

/** One strong colour each, none of them used by project pins. Dark or white edges keep them clear on photos. */
export const LAYER_STYLE: Record<LayerId, { label: string; hint: string; color: string }> = {
  streets: { label: 'Street names', hint: '', color: '#17221e' },
  lots: { label: 'Tax lots', hint: 'With tax lot numbers', color: '#d6006c' },
  districts: { label: 'Neighborhood districts', hint: '', color: '#ffb000' },
  zoning: { label: 'Zoning', hint: 'What each area may be used for', color: '#f5c518' },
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
export const lotsTooFar = computed(() => layers.value.has('lots') && zoom.value < LOT_ZOOM)
export const lotNumbersTooFar = computed(() => layers.value.has('lots') && zoom.value < LOT_NUMBER_ZOOM)
export const failed = signal<ReadonlySet<LayerId>>(new Set())
const mark = (id: LayerId, bad: boolean) => {
  if (failed.peek().has(id) === bad) return
  const next = new Set(failed.peek())
  if (bad) next.add(id); else next.delete(id)
  failed.value = next
}

export const layerData = {
  streets: signal(NOTHING), districts: signal(NOTHING), zoning: signal(NOTHING), lots: signal(NOTHING),
}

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
      for (const id of LAYERS) if (id !== 'lots' && layers.value.has(id) && (id !== 'streets' || plainMap.value)) void loadWhole(id)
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

import { effect } from '@preact/signals'
import type * as maplibregl from 'maplibre-gl'
import { BUFFER_COLOR, labelPoints, layerData, LAYER_STYLE, LOT_NUMBER_ZOOM, LOT_ZOOM, NOTHING, zoomToLots } from './layers.ts'
import * as S from './state.ts'

type Paint<T extends maplibregl.LayerSpecification['type']> = Extract<maplibregl.LayerSpecification, { type: T }>['paint']
const BOLD = ['Noto Sans Bold']
const byZoom = (...stops: number[]) => ['interpolate', ['linear'], ['zoom'], ...stops] as unknown as maplibregl.ExpressionSpecification

/**
 * Add the reference layers under the project pins. Areas and lines go below street names;
 * numbers and district names go in with the labels. Returns a stop function.
 */
export function addReferenceLayers(map: maplibregl.Map, firstLabel: string | undefined): () => void {
  for (const id of ['zoning', 'zoning-names', 'lots', 'districts', 'district-names', 'radius', 'parcel']) map.addSource(id, { type: 'geojson', data: NOTHING, ...(id === 'lots' && { tolerance: 0.1, maxzoom: 17 }) })
  const line = (id: string, source: string, paint: Paint<'line'>, extra: object = {}) =>
    map.addLayer({ id, type: 'line', source, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint, ...extra }, firstLabel)

  map.addLayer({ id: 'zoning-fill', type: 'fill', source: 'zoning', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.42 } }, firstLabel)
  line('zoning-line', 'zoning', { 'line-color': '#fff', 'line-width': 1.5 })

  // The buffer: dark enough to read at a glance on the map and on photos.
  map.addLayer({ id: 'radius-fill', type: 'fill', source: 'radius', paint: { 'fill-color': BUFFER_COLOR, 'fill-opacity': 0.26 } }, firstLabel)

  map.addLayer({ id: 'lots-hit', type: 'fill', source: 'lots', minzoom: LOT_ZOOM, paint: { 'fill-color': LAYER_STYLE.lots.color, 'fill-opacity': 0.03 } }, firstLabel)
  line('lots-edge', 'lots', { 'line-color': '#fff', 'line-width': byZoom(15, 1.5, 18, 5), 'line-opacity': 0.75 }, { minzoom: 15 })
  line('lots-line', 'lots', { 'line-color': LAYER_STYLE.lots.color, 'line-width': byZoom(14, 0.6, 16, 1.4, 19, 2.6) }, { minzoom: LOT_ZOOM })

  line('districts-edge', 'districts', { 'line-color': '#17130a', 'line-width': byZoom(10, 5, 16, 11) })
  line('districts-line', 'districts', { 'line-color': LAYER_STYLE.districts.color, 'line-width': byZoom(10, 2.5, 16, 6) })

  line('radius-edge', 'radius', { 'line-color': '#fff', 'line-width': 9 })
  line('radius-line', 'radius', { 'line-color': BUFFER_COLOR, 'line-width': 5 })
  map.addLayer({ id: 'parcel-fill', type: 'fill', source: 'parcel', paint: { 'fill-color': LAYER_STYLE.lots.color, 'fill-opacity': 0.4 } }, firstLabel)
  line('parcel-edge', 'parcel', { 'line-color': '#fff', 'line-width': 8 })
  line('parcel-line', 'parcel', { 'line-color': LAYER_STYLE.lots.color, 'line-width': 4.5 })

  map.addLayer({
    id: 'zoning-names', type: 'symbol', source: 'zoning-names', minzoom: 12.5,
    layout: { 'text-field': ['get', 'zone'], 'text-font': BOLD, 'text-size': byZoom(12.5, 11, 16, 16) }, paint: { 'text-color': '#2a2a2a', 'text-halo-color': '#fff', 'text-halo-width': 2 },
  }, firstLabel)
  // The short number fits inside a lot first; the full one takes over once there is room for it.
  map.addLayer({
    id: 'lots-names', type: 'symbol', source: 'lots', minzoom: LOT_NUMBER_ZOOM,
    layout: {
      'text-field': ['step', ['zoom'], ['get', 'num'], 17.6, ['case', ['==', ['get', 'map'], ''], ['get', 'num'], ['concat', ['get', 'map'], '\n', ['get', 'num']]]],
      'text-font': BOLD, 'text-size': byZoom(LOT_NUMBER_ZOOM, 10, 18, 12.5, 20, 16), 'text-padding': 1, 'text-line-height': 1.1,
    },
    paint: { 'text-color': '#a00050', 'text-halo-color': '#fff', 'text-halo-width': 2 },
  }, firstLabel)
  map.addLayer({
    id: 'radius-names', type: 'symbol', source: 'radius',
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['get', 'label'], 'text-font': BOLD, 'text-size': 15, 'text-offset': [0, -1], 'text-keep-upright': true },
    paint: { 'text-color': BUFFER_COLOR, 'text-halo-color': '#fff', 'text-halo-width': 2.5 },
  })
  map.addLayer({
    id: 'districts-names', type: 'symbol', source: 'district-names', maxzoom: 17,
    layout: { 'text-field': ['get', 'name'], 'text-font': BOLD, 'text-size': byZoom(10, 12, 14, 20), 'text-max-width': 7, 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': '#17130a', 'text-halo-color': LAYER_STYLE.districts.color, 'text-halo-width': 2.5 },
  })

  const src = (id: string) => map.getSource(id) as maplibregl.GeoJSONSource
  const streetLabels = strengthenStreetNames(map)
  const show = (ids: string[], on: boolean) => { for (const id of ids) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none') }
  const stops = [
    effect(() => { src('lots').setData(layerData.lots.value) }),
    effect(() => { src('zoning').setData(layerData.zoning.value); src('zoning-names').setData(labelPoints(layerData.zoning.value)) }),
    effect(() => { src('districts').setData(layerData.districts.value); src('district-names').setData(labelPoints(layerData.districts.value)) }),
    effect(() => {
      const on = S.layers.value
      show(streetLabels, on.has('streets'))
      show(['lots-hit', 'lots-edge', 'lots-line', 'lots-names'], on.has('lots'))
      show(['districts-edge', 'districts-line', 'districts-names'], on.has('districts'))
      show(['zoning-fill', 'zoning-line', 'zoning-names'], on.has('zoning'))
    }),
    effect(() => { if (zoomToLots.value) map.easeTo({ zoom: 16.5, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900, essential: true }) }),
  ]
  return () => stops.forEach((stop) => stop())
}

/** "Northwest Wall Street" -> "NW Wall St", as on street signs, so more names fit. */
const shortName = (() => {
  const starts = { Northwest: 'NW', Northeast: 'NE', Southwest: 'SW', Southeast: 'SE' }
  const ends = { Street: 'St', Avenue: 'Ave', Road: 'Rd', Drive: 'Dr', Court: 'Ct', Lane: 'Ln', Place: 'Pl', Boulevard: 'Blvd', Circle: 'Cir', Highway: 'Hwy', Parkway: 'Pkwy' }
  const name = ['var', 'name'], size = ['length', name]
  const front = ['case', ...Object.entries(starts).flatMap(([long, short]) => [['==', ['slice', name, 0, long.length + 1], `${long} `], ['concat', short, ['slice', name, long.length]]]), name]
  const back = ['case', ...Object.entries(ends).flatMap(([long, short]) => [
    ['all', ['>', size, long.length], ['==', ['slice', name, ['max', 0, ['-', size, long.length + 1]]], ` ${long}`]],
    ['concat', ['slice', name, 0, ['max', 0, ['-', size, long.length]]], short],
  ]), name]
  return ['let', 'name', ['to-string', ['coalesce', ['get', 'name_en'], ['get', 'name']]], ['let', 'name', front, back]] as unknown as maplibregl.ExpressionSpecification
})()

/** The basemap prints street names small, pale and late. Make them dark, larger, and visible two zoom levels sooner. */
function strengthenStreetNames(map: maplibregl.Map): string[] {
  const ids = map.getStyle().layers.filter((l) => l.type === 'symbol' && l['source-layer'] === 'transportation_name').map((l) => l.id)
  for (const id of ids.filter((i) => i.startsWith('highway-name'))) {
    const major = id.endsWith('major')
    map.setLayerZoomRange(id, major ? 11.5 : id.endsWith('minor') ? 13.5 : 15.5, 24)
    map.setLayoutProperty(id, 'text-field', shortName)
    map.setLayoutProperty(id, 'text-font', major ? BOLD : ['Noto Sans Regular'])
    map.setLayoutProperty(id, 'text-size', major ? byZoom(11.5, 11.5, 14, 14, 18, 19) : byZoom(13.5, 11, 15, 13, 18, 17))
    map.setLayoutProperty(id, 'symbol-spacing', 220)
    map.setPaintProperty(id, 'text-color', id.endsWith('path') ? '#4d5a54' : '#111a16')
    map.setPaintProperty(id, 'text-halo-color', '#fff')
    map.setPaintProperty(id, 'text-halo-width', 2.2)
    map.setPaintProperty(id, 'text-halo-blur', 0)
  }
  return ids
}


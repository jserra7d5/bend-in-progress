import { batch, effect } from '@preact/signals'
import type { Feature, FeatureCollection } from 'geojson'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { bounds, vertices } from '../../shared/geo.ts'
import { lotSize } from '../../shared/layers.ts'
import { CATEGORIES, type LngLat, type Project } from '../../shared/types.ts'
import { CATEGORY } from './categories.ts'
import { radiusLabel } from './format.ts'
import { areaAt, lotsShown, openArea, PLACE_COLOR, PLACE_OUTLINE_ZOOM } from './layers.ts'
import { addReferenceLayers } from './map-layers.ts'
import * as S from './state.ts'

maplibregl.setWorkerUrl(workerUrl)

export const TILES = 'https://tiles.arcgis.com/tiles/JisFYcK2mIVg9ueP/arcgis/rest/services'
/** The city's own aerial surveys, published as open map tiles. */
export const IMAGERY: { year: S.PhotoYear; service: string; minzoom: number; maxzoom: number }[] = [
  { year: 2004, service: 'Imagery_2004', minzoom: 12, maxzoom: 20 },
  { year: 2013, service: 'COB2013TilePkg', minzoom: 12, maxzoom: 20 },
  { year: 2019, service: 'City_of_Bend_2019_Imagery', minzoom: 12, maxzoom: 20 },
  { year: 2022, service: 'BendFirst', minzoom: 12, maxzoom: 20 },
  { year: 2026, service: 'Imagery_2026_Final', minzoom: 12, maxzoom: 20 },
]

/** Photos are a little see-through, so the street map helps orient and what is drawn on top stands out. */
export const PHOTO_OPACITY = 0.8

export const CITY_VIEW: [LngLat, LngLat] = [[-121.385, 44.0], [-121.235, 44.125]]
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }
export const isMobile = () => S.phone.peek()
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const collection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features })
const props = (p: Project) => ({ id: p.id, category: p.category, title: p.title, size: Math.min(1, Math.sqrt((p.budget ?? 0) / 3e7)) })
const toPoint = (p: Project): Feature => ({ type: 'Feature', geometry: { type: 'Point', coordinates: p.point }, properties: props(p) })
const toShape = (p: Project): Feature => ({ type: 'Feature', geometry: p.shape!, properties: props(p) })

const colorByCategory = ['match', ['get', 'category'], ...CATEGORIES.flatMap((c) => [c, CATEGORY[c].color]), '#555'] as unknown as maplibregl.ExpressionSpecification

/** Draw one pin: a coloured disc with a white rim and glyph. */
function pinImage(color: string, glyph: string): ImageData {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.shadowOffsetY = 2
  g.fillStyle = '#fff'
  g.beginPath(); g.arc(32, 31, 27, 0, Math.PI * 2); g.fill()
  g.shadowColor = 'transparent'
  g.fillStyle = color
  g.beginPath(); g.arc(32, 31, 23.5, 0, Math.PI * 2); g.fill()
  g.translate(32 - 15.6, 31 - 15.6); g.scale(1.3, 1.3)
  g.fillStyle = '#fff'
  g.fill(new Path2D(glyph), 'evenodd')
  return g.getImageData(0, 0, size, size)
}

/** Always an expression, even with nothing chosen: switching from a constant recompiles the shader mid-animation. */
const emphasis = (id: string, chosen: number, others: number) => ['case', ['==', ['get', 'id'], id], chosen, others] as unknown as maplibregl.ExpressionSpecification

/** Fade between dots and pins over half a zoom level instead of swapping them. */
const fade = (from: number, to: number) => ['interpolate', ['linear'], ['zoom'], 13.2, from, 13.8, to] as unknown as maplibregl.ExpressionSpecification

export function circleAround([lng, lat]: LngLat, miles: number): Feature {
  const dLat = miles / 69.05, dLng = dLat / Math.cos((lat * Math.PI) / 180)
  const ring = Array.from({ length: 65 }, (_, i) => [lng + dLng * Math.cos((i / 32) * Math.PI), lat + dLat * Math.sin((i / 32) * Math.PI)])
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { label: radiusLabel(miles) } }
}

/** How much of the map is hidden, in pixels from each side. Things slide over the map, so it never has to resize. The sizes are in styles.css. */
export const covered = () => isMobile()
  ? { top: 0, bottom: S.listCovers() ? Math.round(innerHeight * 0.5) : 0, left: 0 }
  : { top: S.menu.peek() === 'table' ? Math.round(innerHeight * 0.46) + 10 : 0, bottom: 0, left: S.listOut.peek() ? 420 : 0 }

const besideMenu = () => (!isMobile() && ['layers', 'legend', 'filters'].includes(S.menu.peek() ?? '') ? 350 : 0)

/** Keep what the camera is aimed at clear of whatever is open. */
export const padding = () => {
  const { top, bottom, left } = covered(), edge = isMobile() ? 45 : 60
  // The radius bar sits along the top while there is a spot to measure from.
  return { top: top + (S.place.peek() ? 118 : edge), bottom: bottom + (S.basemapOut.peek() ? 110 : edge), left: left + Math.max(edge, besideMenu()), right: edge }
}
export const openingPadding = () => ({ top: 16, bottom: 16, left: covered().left + Math.max(16, besideMenu()), right: 16 })

/** Start the full map, or the plain one where WebGL is missing. Never throws. */
export function startMap(container: HTMLElement): () => void {
  try { return createMap(container) } catch (err) {
    console.warn('WebGL map unavailable, using the basic map:', (err as Error).message)
  }
  container.replaceChildren()
  container.classList.remove('maplibregl-map')
  let stopped = false, stop = () => {}
  import('./map-basic.ts').then((m) => { if (!stopped) stop = m.createBasicMap(container) })
    .catch((err: Error) => console.error('Basic map failed:', err.message))
  return () => { stopped = true; stop() }
}

function createMap(container: HTMLElement): () => void {
  const map = new maplibregl.Map({
    container, style: 'https://tiles.openfreemap.org/styles/positron', bounds: CITY_VIEW,
    dragRotate: false, touchPitch: false,
    fitBoundsOptions: { padding: openingPadding() },
    maxBounds: [[-121.9, 43.6], [-120.8, 44.5]], minZoom: 9, maxZoom: 20, attributionControl: false,
  })
  // Credits are in the MapInfo panel, for both kinds of map.
  // North is always up: turning or tilting by accident is easy on a phone, and there is no button to undo it.
  map.touchZoomRotate.disableRotation()
  map.keyboard.disableRotation()
  const zoomBy = (step: number) => (options?: maplibregl.AnimationOptions, event?: unknown) => map.zoomTo(map.getZoom() + step, { ...options, around: S.zoomTarget() }, event)
  map.zoomIn = zoomBy(1)
  map.zoomOut = zoomBy(-1)
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right')
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 130, unit: 'imperial' }), 'bottom-left')
  // Only a finger or mouse sends this; the app's own camera moves don't.
  map.on('dragstart', S.tuckBars)
  const disposers: (() => void)[] = []
  const src = (id: string) => map.getSource(id) as maplibregl.GeoJSONSource

  const reportBounds = () => {
    // Only count what can be seen.
    const { top, bottom, left } = covered(), { clientWidth, clientHeight } = container
    const nw = map.unproject([left, top]), se = map.unproject([clientWidth, clientHeight - bottom])
    batch(() => { S.zoom.value = map.getZoom(); S.viewBounds.value = [[nw.lng, se.lat], [se.lng, nw.lat]] })
  }

  map.on('load', () => {
    softenBasemap(map)
    const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    for (const c of CATEGORIES) map.addImage(`pin-${c}`, pinImage(CATEGORY[c].color, CATEGORY[c].glyph), { pixelRatio: 2 })
    for (const id of ['shapes', 'dots', 'points', 'place', 'chosen']) map.addSource(id, { type: 'geojson', data: EMPTY })

    disposers.push(addReferenceLayers(map, firstLabel))
    // Areas go under the UGB and city limits, whose lines they often share.
    const area = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false] as unknown as maplibregl.ExpressionSpecification
    map.addLayer({ id: 'shape-fill', type: 'fill', source: 'shapes', filter: area, paint: { 'fill-color': colorByCategory, 'fill-opacity': emphasis('', 0.35, 0.14) } }, 'ugb-edge')
    map.addLayer({ id: 'shape-edge', type: 'line', source: 'shapes', filter: area, layout: { 'line-join': 'round' }, paint: { 'line-color': colorByCategory, 'line-width': 1.2, 'line-opacity': 0.6 } }, 'ugb-edge')
    map.addLayer({
      id: 'shape-line', type: 'line', source: 'shapes', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colorByCategory, 'line-opacity': emphasis('', 1, 0.75), 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 16, 8] },
    }, firstLabel)

    map.addLayer({
      id: 'dot-permits', type: 'circle', source: 'dots', filter: ['==', ['get', 'category'], 'permits'],
      paint: { 'circle-color': CATEGORY.permits.color, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2, 14, 4.5, 17, 9], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 15, 1.5] },
    })
    // Development has hundreds of entries, so it stays as dots (sized by value) until you zoom in.
    map.addLayer({
      id: 'dot-development', type: 'circle', source: 'dots', maxzoom: 14, filter: ['==', ['get', 'category'], 'development'],
      paint: {
        'circle-color': CATEGORY.development.color, 'circle-opacity': fade(0.85, 0), 'circle-stroke-opacity': fade(1, 0), 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.2,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, ['+', 2.5, ['*', 5, ['get', 'size']]], 13.5, ['+', 5, ['*', 10, ['get', 'size']]]],
      },
    })
    const pinLayout = { 'icon-image': ['concat', 'pin-', ['get', 'category']], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 10.5, 0.55, 14, 1] } as maplibregl.SymbolLayerSpecification['layout']
    // Under the pins, so pins keep their place and names fit around them, the most valuable projects first.
    for (const source of ['dots', 'points']) map.addLayer({
      id: `names-${source}`, type: 'symbol', source, minzoom: S.PROJECT_NAME_ZOOM, filter: ['!=', ['get', 'category'], 'plans'],
      layout: {
        'text-field': ['get', 'title'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], S.PROJECT_NAME_ZOOM, 12, 18, 15], 'text-max-width': 11, 'text-line-height': 1.1, 'text-padding': 3,
        'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': emphasis('', 2.3, 1.35), 'text-justify': 'auto', 'symbol-sort-key': ['-', 0, ['get', 'size']],
      },
      paint: { 'text-color': colorByCategory, 'text-halo-color': '#fff', 'text-halo-width': 2.2 },
    })
    map.addLayer({ id: 'pin-development', type: 'symbol', source: 'dots', minzoom: 13.2, filter: ['==', ['get', 'category'], 'development'], layout: pinLayout, paint: { 'icon-opacity': fade(0, 1) } })
    map.addLayer({ id: 'pins', type: 'symbol', source: 'points', layout: pinLayout })
    // Over the pins, so the spot someone asked for is never hidden. Its lot's outline takes over close in.
    const whenFar = ['interpolate', ['linear'], ['zoom'], PLACE_OUTLINE_ZOOM - 0.4, 1, PLACE_OUTLINE_ZOOM, ['case', ['get', 'outlined'], 0, 1]] as unknown as maplibregl.ExpressionSpecification
    map.addLayer({ id: 'place-dot', type: 'circle', source: 'place', paint: { 'circle-radius': 14, 'circle-color': PLACE_COLOR, 'circle-stroke-color': '#fff', 'circle-stroke-width': 4, 'circle-opacity': whenFar, 'circle-stroke-opacity': whenFar } })
    map.addLayer({ id: 'chosen-halo', type: 'circle', source: 'chosen', paint: { 'circle-radius': 25, 'circle-radius-transition': { duration: 260 }, 'circle-color': '#fff', 'circle-opacity': 0.9, 'circle-stroke-color': colorByCategory, 'circle-stroke-width': 3 } })
    map.addLayer({ id: 'chosen-pin', type: 'symbol', source: 'chosen', layout: { 'icon-image': ['concat', 'pin-', ['get', 'category']], 'icon-allow-overlap': true, 'icon-size': 1.15 } })

    map.moveLayer('districts-names')
    map.moveLayer('plan-names')
    map.moveLayer('area-names')

    disposers.push(
      effect(() => {
        const dots: Feature[] = [], points: Feature[] = [], shapes: Feature[] = []
        for (const p of S.visible.value) {
          (p.category === 'permits' || p.category === 'development' ? dots : points).push(toPoint(p))
          if (p.shape) shapes.push(toShape(p))
        }
        src('dots').setData(collection(dots)); src('points').setData(collection(points)); src('shapes').setData(collection(shapes))
      }),
      effect(() => {
        const p = S.selected.value
        src('chosen').setData(p ? collection([toPoint(p)]) : EMPTY)
        const id = p?.id ?? ''
        // Leave room for the larger ring around the open one.
        for (const names of ['names-dots', 'names-points']) map.setLayoutProperty(names, 'text-radial-offset', emphasis(id, 2.3, 1.35))
        map.setPaintProperty('shape-line', 'line-opacity', emphasis(id, 1, id ? 0.3 : 0.75))
        map.setPaintProperty('shape-fill', 'fill-opacity', emphasis(id, 0.35, id ? 0.07 : 0.14))
        if (p) {
          map.setPaintProperty('chosen-halo', 'circle-radius', 12)
          requestAnimationFrame(() => { if (map.getLayer('chosen-halo')) map.setPaintProperty('chosen-halo', 'circle-radius', 25) })
          focus(map, p)
        }
      }),
      effect(() => {
        const here = S.place.value
        src('place').setData(here ? collection([{ type: 'Feature', geometry: { type: 'Point', coordinates: here.point }, properties: { outlined: Boolean(here.parcel) } }]) : EMPTY)
        src('parcel').setData(here?.parcel ? collection([{ type: 'Feature', geometry: here.parcel.shape, properties: {} }]) : EMPTY)
      }),
      growRadius((f) => src('radius').setData(f ? collection([f]) : EMPTY)),
      watchPlaceCamera(map),
      effect(() => {
        const box = openArea.value && bounds(vertices(openArea.value.feature.geometry))
        if (box) glide(map, box, 16)
      }),
      effect(() => {
        if (!S.frameResults.value) return
        const b = bounds(S.visible.peek().map((p) => p.point))
        if (b) glide(map, b, 16)
      }),
      effect(() => { showImagery(map, S.imagery.value, firstLabel) }),
      effect(() => { S.listCovers(); S.listOut.value; S.menu.value; reportBounds() }),
    )
    map.on('moveend', reportBounds)
    wireClicks(map)
  })

  const observer = new ResizeObserver(() => map.resize())
  observer.observe(container)
  if (import.meta.env.DEV) Object.assign(window, { __map: map })
  return () => { disposers.forEach((d) => d()); observer.disconnect(); map.remove() }
}

const easeOut = (t: number) => 1 - (1 - t) ** 3

/** Glide for short hops; zoom out and back in for long ones, so the eye can follow. */
function glide(map: maplibregl.Map, box: [LngLat, LngLat], maxZoom: number): void {
  const camera = map.cameraForBounds(box, { padding: padding(), maxZoom })
  if (!camera?.center) return
  const { center, zoom } = camera
  if (calm.matches) { map.jumpTo({ center, zoom }); return }
  const to = map.project(center), size = map.getContainer()
  const screens = Math.hypot(to.x - size.clientWidth / 2, to.y - size.clientHeight / 2) / size.clientWidth
  if (screens > 1.2) map.flyTo({ center, zoom, curve: 1.3, maxDuration: 1800, essential: true })
  else map.easeTo({ center, zoom, duration: 550 + Math.min(450, screens * 500), easing: easeOut, essential: true })
}

/** Grow the "nearby" circle to its new size rather than snapping to it. */
function growRadius(draw: (f: Feature | undefined) => void): () => void {
  let at = '', shown = 0, frame = 0
  const stop = effect(() => {
    const here = S.place.value, target = S.radius.value
    cancelAnimationFrame(frame)
    if (!here) { at = ''; draw(undefined); return }
    const key = here.point.join()
    if (key !== at) { at = key; shown = 0 }
    if (shown === target) return
    const from = shown, began = performance.now()
    const tick = (now: number) => {
      const t = calm.matches ? 1 : Math.min(1, Math.max(0, (now - began) / 480))
      shown = t === 1 ? target : from + (target - from) * easeOut(t)
      const ring = circleAround(here.point, Math.max(shown, 0.001))
      ring.properties = { label: radiusLabel(target) }
      draw(ring)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  })
  return () => { stop(); cancelAnimationFrame(frame) }
}

function focus(map: maplibregl.Map, p: Project): void {
  const box = p.shape && bounds(vertices(p.shape))
  if (box) glide(map, box, 16)
  else glide(map, [p.point, p.point], Math.max(map.getZoom(), 15))
}

/** Move the camera when the place or radius changes, but not when the lot outline arrives late. */
function watchPlaceCamera(map: maplibregl.Map): () => void {
  let last = ''
  return effect(() => {
    const here = S.place.value, r = S.radius.value
    const key = here ? `${here.point.join()}|${r}` : ''
    if (here && key !== last) {
      const box = bounds(vertices(circleAround(here.point, r).geometry))!
      glide(map, box, 17)
    }
    last = key
  })
}

/** Radius on screen of a pin or dot, rim included. Mirrors the sizes in the layer styles above. */
function drawnRadius(layer: string, zoom: number, size: number): number {
  const between = (z0: number, v0: number, z1: number, v1: number) => v0 + (v1 - v0) * Math.min(1, Math.max(0, (zoom - z0) / (z1 - z0)))
  if (layer === 'chosen-pin') return 15.5
  if (layer === 'dot-development') return between(10, 2.5 + 5 * size, 13.5, 5 + 10 * size) + 1.2
  if (layer === 'dot-permits') return (zoom < 14 ? between(11, 2, 14, 4.5) : between(14, 4.5, 17, 9)) + 1
  return 13.5 * between(10.5, 0.55, 14, 1)
}

function wireClicks(map: maplibregl.Map): void {
  const layers = ['chosen-pin', 'pins', 'pin-development', 'dot-development', 'dot-permits', 'shape-line', 'shape-fill']
  const reach = matchMedia('(pointer: coarse)').matches ? 12 : 0
  /** What is under the pointer: the closest pin or dot actually touched, then lines, then areas. */
  const hit = (point: maplibregl.Point) => {
    // Lines are thin, so a mouse gets 2px of help with those. Pins and dots get none.
    const slack = Math.max(reach, 2)
    const found = map.queryRenderedFeatures([[point.x - slack, point.y - slack], [point.x + slack, point.y + slack]], { layers })
    let best: (typeof found)[number] | undefined, nearest = Infinity
    for (const f of found) {
      if (f.geometry.type !== 'Point') continue
      const away = map.project(f.geometry.coordinates as LngLat).dist(point)
      if (away <= drawnRadius(f.layer.id, map.getZoom(), Number(f.properties.size)) + reach && away < nearest) { best = f; nearest = away }
    }
    return best ?? found.find((f) => f.layer.id === 'shape-line') ?? found.find((f) => f.layer.id === 'shape-fill' && !(f.properties.category === 'plans' && lotsShown()))
  }
  map.on('click', (e) => {
    const f = hit(e.point)
    if (f) { S.select(String(f.properties.id)); return }
    const at: LngLat = [e.lngLat.lng, e.lngLat.lat], area = areaAt(at)
    if (area) { S.selectArea(area, at); return }
    if (map.getZoom() >= 14) void S.showPlace({ point: at })
  })
  if (!matchMedia('(hover: hover)').matches) return
  const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 18, className: 'tip' })
  map.on('mousemove', (e) => {
    const f = hit(e.point)
    map.getCanvas().style.cursor = f || areaAt([e.lngLat.lng, e.lngLat.lat]) ? 'pointer' : ''
    if (f && f.layer.id !== 'shape-fill') { tip.setLngLat(e.lngLat).setText(String(f.properties.title)).addTo(map); return }
    const lot = lotsShown() ? map.queryRenderedFeatures(e.point, { layers: ['lots-hit'] })[0]?.properties : undefined
    if (lot) tip.setLngLat(e.lngLat).setText(`Tax lot ${lot.lot}${lot.acres ? `, ${lotSize(lot.acres)}` : ''}`).addTo(map)
    else tip.remove()
  })
  map.on('mouseout', () => tip.remove())
}

function showImagery(map: maplibregl.Map, year: number | null, before: string | undefined): void {
  const chosen = IMAGERY.find((i) => i.year === year)
  if (chosen && !map.getLayer(`air-${chosen.year}`)) {
    map.addSource(`air-${chosen.year}`, {
      type: 'raster', tiles: [`${TILES}/${chosen.service}/MapServer/tile/{z}/{y}/{x}`], tileSize: 256,
      minzoom: chosen.minzoom, maxzoom: chosen.maxzoom, bounds: [-121.45, 43.95, -121.15, 44.2],
    })
    // Photos go under our own overlays, which start at the radius layer.
    map.addLayer({ id: `air-${chosen.year}`, type: 'raster', source: `air-${chosen.year}`, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 700 } } }, map.getLayer('zoning-fill') ? 'zoning-fill' : before)
  }
  if (chosen) map.setPaintProperty(`air-${chosen.year}`, 'raster-opacity', PHOTO_OPACITY)
  const clearOthers = () => {
    if (S.imagery.peek() !== year) return
    for (const { year: y } of IMAGERY) if (y !== year && map.getLayer(`air-${y}`)) map.setPaintProperty(`air-${y}`, 'raster-opacity', 0)
  }
  // Keep the last photo until this one has loaded, so there is no flash of street map between them.
  if (chosen) map.once('idle', clearOthers); else clearOthers()
  if (chosen && map.getZoom() < 14.5 && !S.framed()) map.easeTo({ zoom: 15, duration: calm.matches ? 0 : 900, easing: easeOut, essential: true })
}

/** A little colour in the water and parks, so people can orient by the river. */
function softenBasemap(map: maplibregl.Map): void {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', '#f4f3ef')
    if (layer.type === 'fill' && /^water/.test(layer.id)) map.setPaintProperty(layer.id, 'fill-color', '#a9cfe0')
    if (layer.type === 'line' && /^waterway/.test(layer.id)) map.setPaintProperty(layer.id, 'line-color', '#a9cfe0')
    if (layer.type === 'fill' && /park|wood|grass/.test(layer.id)) map.setPaintProperty(layer.id, 'fill-color', '#dbe8d3')
  }
}

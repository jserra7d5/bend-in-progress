import { batch, effect } from '@preact/signals'
import type { FeatureCollection, Point } from 'geojson'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { anchor, bounds, labelPlaces, vertices } from '../../shared/geo.ts'
import { AREA_LAYERS } from '../../shared/layers.ts'
import type { LngLat, Project } from '../../shared/types.ts'
import { CATEGORY } from './categories.ts'
import { radiusLabel } from './format.ts'
import { AREA_DRAW, areaAt, areaNames, BUFFER_COLOR, districtNames, labelPoints, layerData, LAYER_STYLE, LOT_ZOOM, PLACE_COLOR, PLACE_OUTLINE_ZOOM, lotsShown, openArea, plainMap, PLAN_NAME_ZOOM, planNames, zoomToLots } from './layers.ts'
import { circleAround, CITY_VIEW, covered, IMAGERY, openingPadding, padding, PHOTO_OPACITY, TILES } from './map.ts'
import * as S from './state.ts'

const flip = ([lng, lat]: LngLat): L.LatLngTuple => [lat, lng]
const box = (b: [LngLat, LngLat]): L.LatLngBoundsExpression => [flip(b[0]), flip(b[1])]

/** The same map without WebGL, for browsers with graphics acceleration turned off. */
export function createBasicMap(container: HTMLElement): () => void {
  const map = L.map(container, { attributionControl: false, preferCanvas: true, minZoom: 9, maxZoom: 20, zoomControl: false })
  const zoomBy = (step: number) => {
    const at = S.zoomTarget()
    return map.setZoomAround(at ? flip(at) : map.getCenter(), map.getZoom() + step)
  }
  map.zoomIn = () => zoomBy(1)
  map.zoomOut = () => zoomBy(-1)
  L.control.zoom({ position: 'topright' }).addTo(map)
  L.control.scale({ position: 'bottomleft', metric: false, maxWidth: 130 }).addTo(map)
  map.on('dragstart', S.tuckBars)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxNativeZoom: 19, maxZoom: 20, className: 'soft-tiles' }).addTo(map)
  // Reference layers sit under the projects; their names sit on top and ignore the mouse.
  map.createPane('areas').style.zIndex = '350'
  map.createPane('names').style.cssText += 'z-index:450;pointer-events:none'
  // Over the lot lines, under the names.
  map.createPane('spot-lines').style.cssText += 'z-index:420;pointer-events:none'
  const spotLines = L.svg({ pane: 'spot-lines' })
  // Leaflet draws its pins at 600.
  map.createPane('spot').style.cssText += 'z-index:620;pointer-events:none'
  const areas = L.canvas({ pane: 'areas' })
  plainMap.value = true
  const projects = L.layerGroup().addTo(map), overlay = L.layerGroup().addTo(map)
  let air: L.TileLayer | undefined, started = false

  const fit = (b: [LngLat, LngLat], maxZoom = 20) => {
    const p = started ? padding() : openingPadding()
    const moving = started && !matchMedia('(prefers-reduced-motion: reduce)').matches
    map[moving ? 'flyToBounds' : 'fitBounds'](box(b), { paddingTopLeft: [p.left, p.top], paddingBottomRight: [p.right, p.bottom], maxZoom, ...(moving ? { duration: 0.75, easeLinearity: 0.2 } : { animate: false }) })
  }
  const report = () => {
    const { top, bottom, left } = covered(), { clientWidth, clientHeight } = container
    const nw = map.containerPointToLatLng([left, top]), se = map.containerPointToLatLng([clientWidth, clientHeight - bottom])
    // Leaflet counts zoom one step higher than MapLibre.
    batch(() => { S.zoom.value = map.getZoom() - 1; S.viewBounds.value = [[nw.lng, se.lat], [se.lng, nw.lat]] })
  }
  const click = (id: string) => (e: L.LeafletMouseEvent) => { L.DomEvent.stopPropagation(e); S.select(id) }

  /** Markers stay put between updates; only what changed is added, removed or restyled. */
  const drawn = new Map<string, { p: Project; dot: L.CircleMarker; shape?: L.GeoJSON }>()
  const style = (id: string, chosen: boolean) => {
    const d = drawn.get(id)
    if (!d) return
    const { category, budget } = d.p
    const radius = category === 'permits' ? 3.5 : category === 'development' ? 5 + 7 * Math.min(1, Math.sqrt((budget ?? 0) / 3e7)) : 9
    d.dot.setStyle({ weight: chosen ? 4 : 1.5 }).setRadius(chosen ? 14 : radius)
    d.shape?.setStyle({ weight: chosen ? 7 : 4, fillOpacity: chosen ? 0.35 : 0.12 })
    if (chosen) { d.shape?.bringToFront(); d.dot.bringToFront() }
  }
  const add = (p: Project) => {
    const color = CATEGORY[p.category].color
    const shape = p.shape && L.geoJSON(p.shape, { style: { color, opacity: 0.75 }, pointToLayer: (_, at) => L.circleMarker(at, { radius: 5, color }) }).on('click', (e) => { if (!(p.category === 'plans' && lotsShown())) click(p.id)(e) }).addTo(projects)
    const dot = L.circleMarker(flip(p.point), { fillColor: color, fillOpacity: 0.9, color: '#fff' })
      .bindTooltip(() => { const el = document.createElement('span'); el.textContent = p.title; return el }).on('click', click(p.id)).addTo(projects)
    drawn.set(p.id, { p, dot, shape })
    style(p.id, false)
  }

  /** A coloured line on a wider contrasting one, readable on the map and on photos. */
  const outline = (shape: Parameters<typeof L.geoJSON>[0], color: string, weight: number, edge: string, edgeWeight: number, fill = 0, dash?: string, pane = 'areas', renderer: L.Renderer = areas) => [
    L.geoJSON(shape, { interactive: false, pane, style: { renderer, color: edge, weight: edgeWeight, opacity: 1, fill: false } }),
    L.geoJSON(shape, { interactive: false, pane, style: { renderer, color, weight, opacity: 1, dashArray: dash, lineCap: dash ? 'butt' : 'round', fill: fill > 0, fillColor: color, fillOpacity: fill } }),
  ]
  const label = (at: L.LatLngTuple, text: string, kind: string, turn = 0) => {
    const el = document.createElement('span')
    el.textContent = text
    if (turn) el.style.rotate = `${turn}deg`
    return L.marker(at, { interactive: false, keyboard: false, pane: 'names', icon: L.divIcon({ className: `map-name ${kind}`, html: el, iconSize: [0, 0] }) })
  }
  const groups = { streets: L.layerGroup().addTo(map), lots: L.layerGroup().addTo(map), districts: L.layerGroup().addTo(map), zoning: L.layerGroup().addTo(map), areas: L.layerGroup().addTo(map), districtNames: L.layerGroup().addTo(map), areaNames: L.layerGroup().addTo(map) }

  /** Middles of the project names on screen. */
  let named: L.Point[] = []
  /** Tax lot numbers that fit inside their lots, for what's on screen, moved within the lot if a project's name is in the way. */
  const nameLots = (lots: FeatureCollection) => {
    if (map.getZoom() < 17) return
    const screen = map.getBounds()
    for (const { geometry, properties } of lots.features) {
      const [sw, ne] = bounds(vertices(geometry))!
      if (!screen.intersects(box([sw, ne]))) continue
      const a = map.latLngToContainerPoint(flip(sw)), b = map.latLngToContainerPoint(flip(ne)), at = anchor(geometry)
      if (!at || !properties || b.x - a.x < 34 || a.y - b.y < 14) continue
      const full = b.x - a.x > 66 && a.y - b.y > 30, [w, h] = full ? [62, 28] : [34, 14]
      const clear = (p: LngLat) => { const q = map.latLngToContainerPoint(flip(p)); return !named.some((t) => Math.abs(t.x - q.x) < 75 + w / 2 && Math.abs(t.y - q.y) < 20 + h / 2) }
      const spot = clear(at) ? at : labelPlaces(geometry, w, h, map.getZoom() - 1).find(clear)
      if (spot) label(flip(spot), full ? `${properties.map}\n${properties.num}` : properties.num, 'lot-no').addTo(groups.lots)
    }
  }
  /** Over photos the basemap's names are hidden, so write our own along each street. */
  const nameStreets = (streets: FeatureCollection) => {
    const screen = map.getBounds(), taken: { mid: L.Point; name: string }[] = []
    for (const main of [true, false]) {
      for (const { geometry, properties } of streets.features) {
        if (geometry.type !== 'MultiLineString' || properties?.main !== main || (!main && map.getZoom() < 16)) continue
        const name = String(properties.name)
        const pts = geometry.coordinates[0]! as LngLat[], i = Math.floor(pts.length / 2)
        const from = map.latLngToContainerPoint(flip(pts[i - 1]!)), to = map.latLngToContainerPoint(flip(pts[i]!)), mid = from.add(to).divideBy(2)
        const at = map.containerPointToLatLng(mid)
        if (!screen.contains(at) || taken.some((t) => t.mid.distanceTo(mid) < (t.name === name ? 280 : 80))) continue
        taken.push({ mid, name })
        let turn = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
        if (turn > 90) turn -= 180; else if (turn < -90) turn += 180
        label([at.lat, at.lng], name, 'street', turn).addTo(groups.streets)
      }
    }
  }

  fit(CITY_VIEW)
  started = true
  map.on('moveend', report)
  map.on('click', (e) => {
    const at: LngLat = [e.latlng.lng, e.latlng.lat], area = areaAt(at)
    if (area) S.selectArea(area, at)
    else if (map.getZoom() >= 14) void S.showPlace({ point: at })
  })

  let lastPlace = '', lastChosen: string | undefined
  const disposers = [
    effect(() => {
      const next = new Map(S.visible.value.map((p) => [p.id, p]))
      const chosen = S.selected.peek()
      if (chosen) next.set(chosen.id, chosen)
      for (const [id, d] of drawn) if (next.get(id) !== d.p) { d.dot.remove(); d.shape?.remove(); drawn.delete(id) }
      for (const [id, p] of next) if (!drawn.has(id)) add(p)
      if (chosen) style(chosen.id, true)
    }),
    effect(() => {
      const id = S.selected.value?.id
      if (lastChosen && lastChosen !== id) style(lastChosen, false)
      if (id) { if (!drawn.has(id)) add(S.selected.value!); style(id, true) }
      lastChosen = id
    }),
    effect(() => {
      const p = S.selected.value
      if (p) fit(bounds(p.shape ? vertices(p.shape) : [p.point])!, p.shape ? 16 : Math.max(15, map.getZoom()))
    }),
    effect(() => {
      const here = S.place.value, ring = here && circleAround(here.point, S.radius.value)
      overlay.clearLayers()
      if (ring) {
        outline(ring, BUFFER_COLOR, 5, '#fff', 9, 0.26).forEach((l) => l.addTo(overlay))
        label(flip(vertices(ring.geometry)[16]!), radiusLabel(S.radius.value), 'buffer').addTo(overlay)
      }
      const close = S.zoom.value >= PLACE_OUTLINE_ZOOM
      if (here?.parcel) outline(here.parcel.shape, PLACE_COLOR, close ? 8 : 3, '#fff', close ? 13 : 5, 0.22, undefined, 'spot-lines', spotLines).forEach((l) => l.addTo(overlay))
      if (here && !(close && here.parcel)) L.circleMarker(flip(here.point), { interactive: false, pane: 'spot', radius: 15, color: '#fff', weight: 4, fillColor: PLACE_COLOR, fillOpacity: 1 }).addTo(overlay)
      const key = here ? `${here.point.join()}|${S.radius.value}` : ''
      if (ring && key !== lastPlace) fit(bounds(vertices(ring.geometry))!)
      lastPlace = key
    }),
    effect(() => {
      groups.zoning.clearLayers()
      if (!S.layers.value.has('zoning')) return
      const data = layerData.zoning.value
      L.geoJSON(data, { interactive: false, pane: 'areas', style: (f) => ({ renderer: areas, color: '#fff', weight: 1.5, fillColor: String(f?.properties?.color), fillOpacity: 0.42 }) }).addTo(groups.zoning).bringToBack()
      if (S.zoom.value >= 13) for (const f of labelPoints(data).features) if (f.geometry.type === 'Point') label(flip(f.geometry.coordinates as LngLat), String(f.properties?.zone), 'zone').addTo(groups.zoning)
    }),
    effect(() => {
      groups.areas.clearLayers()
      for (const id of AREA_LAYERS) {
        if (!S.layers.value.has(id)) continue
        const { edge, width, fill, dash } = AREA_DRAW[id]
        outline(layerData[id].value, LAYER_STYLE[id].color, width, edge, width + 3, fill, dash?.map((n) => n * width).join(' ')).forEach((l) => l.addTo(groups.areas))
      }
      if (openArea.value) outline(openArea.value.feature, '#17130a', 5, '#fff', 10).forEach((l) => l.addTo(groups.areas))
    }),
    effect(() => {
      groups.areaNames.clearLayers()
      named = []
      S.viewBounds.value
      const taken = S.layers.value.has('districts') ? districtNames.value.features.map((f) => map.latLngToContainerPoint(flip((f.geometry as Point).coordinates as LngLat))) : []
      for (const f of [...areaNames.value.features, ...(S.zoom.value >= PLAN_NAME_ZOOM ? planNames.value.features : [])]) {
        if (f.geometry.type !== 'Point') continue
        const at = flip(f.geometry.coordinates as LngLat), spot = map.latLngToContainerPoint(at)
        if (taken.some((t) => Math.abs(t.x - spot.x) < 100 && Math.abs(t.y - spot.y) < 36)) continue
        taken.push(spot)
        label(at, S.zoom.value >= 12.3 ? `${f.properties!.name}\n${f.properties!.label}` : f.properties!.name, `area ${f.properties!.layer ?? 'plan'}`).addTo(groups.areaNames)
      }
      if (S.zoom.value < S.PROJECT_NAME_ZOOM) return
      for (const p of S.inView.value) {
        if (p.category === 'plans') continue
        const spot = map.latLngToContainerPoint(flip(p.point))
        if (taken.some((t) => Math.abs(t.x - spot.x) < 150 && Math.abs(t.y - spot.y) < 56)) continue
        taken.push(spot)
        named.push(spot.add([0, 32]))
        const name = label(flip(p.point), p.title, 'project').setZIndexOffset(1000).addTo(groups.areaNames)
        name.getElement()!.style.color = CATEGORY[p.category].color
      }
    }),
    effect(() => {
      const b = openArea.value && bounds(vertices(openArea.value.feature.geometry))
      if (b) fit(b, 16)
    }),
    effect(() => {
      groups.districts.clearLayers()
      if (!S.layers.value.has('districts')) return
      const data = layerData.districts.value
      outline(data, LAYER_STYLE.districts.color, 3.5, '#17130a', 7).reverse().forEach((l) => l.addTo(groups.districts).bringToBack())
      groups.zoning.eachLayer((l) => (l as L.GeoJSON).bringToBack())
    }),
    effect(() => {
      groups.districtNames.clearLayers()
      if (!S.layers.value.has('districts')) return
      for (const f of districtNames.value.features) label(flip((f.geometry as Point).coordinates as LngLat), String(f.properties?.name), 'district').addTo(groups.districtNames)
    }),
    effect(() => {
      S.viewBounds.value
      // Project names are placed first, in the effect above.
      S.inView.value
      groups.lots.clearLayers()
      if (!S.layers.value.has('lots') || S.zoom.value < LOT_ZOOM) return
      const data = layerData.lots.value
      L.geoJSON(data, { interactive: false, pane: 'areas', style: { renderer: areas, color: LAYER_STYLE.lots.color, weight: S.zoom.value > 16 ? 2.5 : 1.2, fill: false } }).addTo(groups.lots)
      nameLots(data)
    }),
    effect(() => {
      S.viewBounds.value
      groups.streets.clearLayers()
      if (S.layers.value.has('streets') && S.imagery.value !== null) nameStreets(layerData.streets.value)
    }),
    effect(() => { if (zoomToLots.value) map.flyTo(map.getCenter(), 18, { duration: 0.8 }) }),
    effect(() => {
      const photo = IMAGERY.find((i) => i.year === S.imagery.value)
      const old = air
      air = undefined
      if (!photo) { old?.remove(); return }
      air = L.tileLayer(`${TILES}/${photo.service}/MapServer/tile/{z}/{y}/{x}`, { minZoom: photo.minzoom, maxZoom: 20, opacity: PHOTO_OPACITY }).addTo(map)
      // Keep the previous year underneath until this one has loaded, so there is no flash.
      if (old) { air.once('load', () => old.remove()); setTimeout(() => old.remove(), 4000) }
      if (map.getZoom() < 14 && !S.framed()) map.flyTo(map.getCenter(), 15, { duration: 0.8 })
    }),
    effect(() => {
      if (!S.frameResults.value) return
      const b = bounds(S.visible.peek().map((p) => p.point))
      if (b) fit(b, 16)
    }),
    effect(() => { S.listCovers(); S.listOut.value; S.menu.value; report() }),
  ]
  const observer = new ResizeObserver(() => map.invalidateSize())
  observer.observe(container)
  return () => { disposers.forEach((d) => d()); observer.disconnect(); map.remove() }
}

import { useEffect } from 'preact/hooks'
import { plainMap } from '../layers.ts'
import { infoOpen, page, phone } from '../state.ts'
import { Icon } from './Icon.tsx'
import { Disclaimer } from './Sources.tsx'

const Out = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noopener noreferrer">{children}</a>

/** The "i" on the map: the map's name and purpose, and the way to the sources and tips. The street map's makers require their credit on the map itself, so that is in the corner. Open at first, and closed by moving the map. */
export function MapInfo() {
  const open = infoOpen.value
  useEffect(() => {
    if (!phone.peek()) return
    // It covers a good part of a small screen, so there it folds away by itself once there has been time to read it.
    const timer = setTimeout(() => { infoOpen.value = false }, 10_000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <>
    <p class="credit">{!plainMap.value && <><Out to="https://openfreemap.org">OpenFreeMap</Out> <Out to="https://www.openmaptiles.org/">© OpenMapTiles</Out> </>}<Out to="https://www.openstreetmap.org/copyright">© OpenStreetMap</Out></p>
    <div class="map-info">
      {open && (
        <div id="map-info">
          <h2>Bend in Progress</h2>
          <p class="purpose">See what’s being planned and built around Bend, Oregon: homes, businesses, roads, parks and schools. {phone.value ? 'Tap' : 'Click'} a pin for details, or search an address to see what’s nearby.</p>
          <p>An unofficial map built on public data.</p>
          <Disclaimer />
          <button type="button" class="linkish" onClick={() => { page.value = 'tips' }}>Map tips</button>
        </div>
      )}
      <button type="button" aria-label="About this map" title="About this map" aria-expanded={open} aria-controls="map-info" onClick={() => { infoOpen.value = !open }}><Icon name="info" size={20} /></button>
    </div>
    </>
  )
}

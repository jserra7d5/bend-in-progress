import { useEffect } from 'preact/hooks'
import { plainMap } from '../layers.ts'
import { imagery, infoOpen, phone } from '../state.ts'
import { Icon } from './Icon.tsx'
import { Disclaimer } from './Sources.tsx'

const Out = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noopener noreferrer">{children}</a>

/** The "i" on the map: what the map is for, and the credits the map makers ask for. Open at first, and closed by moving the map. */
export function MapInfo() {
  const open = infoOpen.value
  useEffect(() => {
    if (!phone.peek()) return
    // It covers a good part of a small screen, so there it folds away by itself once there has been time to read it.
    const timer = setTimeout(() => { infoOpen.value = false }, 6000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div class="map-info">
      {open && (
        <div id="map-info">
          <p>An unofficial demo built on public data.</p>
          <Disclaimer />
          <p>Map: {!plainMap.value && <><Out to="https://openfreemap.org">OpenFreeMap</Out> © <Out to="https://www.openmaptiles.org/">OpenMapTiles</Out>, data from </>}<Out to="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</Out>.{imagery.value !== null && ' Aerial photos: City of Bend.'}</p>
        </div>
      )}
      <button type="button" aria-label="About this map" title="About this map" aria-expanded={open} aria-controls="map-info" onClick={() => { infoOpen.value = !open }}><Icon name="info" size={20} /></button>
    </div>
  )
}

import type { ComponentChildren } from 'preact'
import { LAYERS, type LayerId, ZONE_GROUPS } from '../../../shared/layers.ts'
import { failed, LAYER_STYLE, lotNumbersTooFar, lotsTooFar, plainMap, zoomToLots } from '../layers.ts'
import { imagery, layers, layersOpen, showLayers, toggleLayer } from '../state.ts'
import { Icon } from './Icon.tsx'

/** A small piece of map showing each layer as it is drawn. */
const ART: Record<LayerId, ComponentChildren> = {
  // Two street signs on a post.
  streets: <><rect width="32" height="32" fill="#e3ebe4" /><path d="M16 5v27" stroke="#5b6862" stroke-width="2.500" /><rect x="3" y="6" width="24" height="8" rx="1.500" fill="#0b6b3a" /><path d="M7 10h16" stroke="#fff" stroke-width="2" /><path d="M8 17h18l3 3.500-3 3.500H8z" fill="#0b6b3a" /><path d="M12 20.500h12" stroke="#fff" stroke-width="2" /></>,
  lots: <><rect width="32" height="32" fill="#fff" /><path d="M0 13 32 9M0 23l32-4M10 0v11.700M21 0v10.300M7 22.100V32M17 20.900V32M26 19.800V32" fill="none" stroke="#d6006c" stroke-width="2" /></>,
  districts: <><rect width="32" height="32" fill="#e3ebe4" /><g fill="none" stroke-linejoin="round"><path d="M-2 9l11 3 4 9 10-2 4-8 7-3M13 21l-2 13" stroke="#17130a" stroke-width="6.500" /><path d="M-2 9l11 3 4 9 10-2 4-8 7-3M13 21l-2 13" stroke="#ffb000" stroke-width="3" /></g></>,
  zoning: <><rect width="32" height="32" fill="#f5c518" /><path d="M17-1 14 14 33 17V-1z" fill="#ff8fc7" /><path d="M14 14 11 33h22V17z" fill="#2f9be0" /><path d="M17-1 14 14 11 33M14 14l19 3" fill="none" stroke="#fff" stroke-width="1.800" /></>,
}
const Swatch = ({ id }: { id: LayerId }) => <svg class="swatch" viewBox="0 0 32 32" aria-hidden="true">{ART[id]}</svg>

function note(id: LayerId): string {
  if (failed.value.has(id)) return 'Couldn’t load. Move the map or switch it off and on.'
  if (id === 'streets' && plainMap.value) return 'Printed on this map. You can hide them over photos.'
  return LAYER_STYLE[id].hint
}

/** Switches for the reference layers. Each swatch is drawn like its layer, so this is also the map key. */
export function MapLayers() {
  if (!layersOpen.value) return null
  return (
    <section class="map-layers" aria-label="Map layers">
      <header><h2>Map layers</h2><button type="button" class="icon-btn" aria-label="Hide map layers" onClick={() => showLayers(false)}><Icon name="close" size={18} /></button></header>
      {LAYERS.map((id) => {
        const on = layers.value.has(id), hint = note(id)
        // The plain map's pictures have the names baked in, so don't offer a switch that does nothing.
        const fixed = id === 'streets' && plainMap.value && imagery.value === null
        return (
          <div key={id}>
            <label><input type="checkbox" checked={on || fixed} disabled={fixed} onChange={() => toggleLayer(id)} /><Swatch id={id} /><span>{LAYER_STYLE[id].label}{hint && <small>{hint}</small>}</span></label>
            {id === 'lots' && lotNumbersTooFar.value && <button type="button" class="nudge" onClick={() => { zoomToLots.value++ }}>{lotsTooFar.value ? 'Zoom in to see tax lots' : 'Zoom in to see lot numbers'}</button>}
            {id === 'zoning' && on && <ul class="zones">{Object.values(ZONE_GROUPS).map((z) => <li key={z.label}><i style={{ background: z.color }} />{z.label}</li>)}</ul>}
          </div>
        )
      })}
    </section>
  )
}

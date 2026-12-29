import { AREA_LAYERS, type AreaLayerId, type LayerId } from '../../../shared/layers.ts'
import { AREA_DRAW, areaInfo, areaKey, failed, layerData, LAYER_STYLE, lotNumbersTooFar, lotsTooFar, plainMap, zoomToLots } from '../layers.ts'
import { imagery, layers, menu, selectArea, toggleLayer } from '../state.ts'
import { Menu } from './Menu.tsx'
import { Disclaimer } from './Sources.tsx'
import { Swatch } from './Swatch.tsx'

const GROUPS: { title: string; ids: LayerId[] }[] = [
  { title: 'Growth', ids: ['city-limits', 'ugb', 'expansion', 'considered', 'places'] },
  { title: 'Streets, lots and zoning', ids: ['streets', 'lots', 'districts', 'zoning'] },
]

const isArea = (id: LayerId): id is AreaLayerId => (AREA_LAYERS as readonly LayerId[]).includes(id)

function note(id: LayerId): string {
  if (failed.value.has(id)) return 'Couldn’t load. Move the map or switch it off and on.'
  if (id === 'streets' && plainMap.value) return 'Printed on this map. You can hide them over photos.'
  return LAYER_STYLE[id].hint
}

/** Every area in a layer by name, for people who would rather not hunt for it on the map. */
const AreaList = ({ id }: { id: AreaLayerId }) => (
  <details class="area-list"><summary>Go to one by name</summary>
    <ul>{layerData[id].value.features.map(areaInfo).map((a) => <li key={a.id}><button type="button" class="linkish" onClick={() => selectArea(areaKey(id, a.id))}>{a.name}</button></li>)}</ul>
  </details>
)

/** Switches for the reference layers. Each swatch is drawn like its layer. */
export function MapLayers() {
  if (menu.value !== 'layers') return null
  return (
    <Menu id="layers" title="Map layers">
      {GROUPS.map((g) => <fieldset key={g.title}><legend>{g.title}</legend>{g.ids.map((id) => {
        const on = layers.value.has(id), hint = note(id)
        // The plain map's pictures have the names baked in, so don't offer a switch that does nothing.
        const fixed = id === 'streets' && plainMap.value && imagery.value === null
        return (
          <div key={id}>
            <label><input type="checkbox" checked={on || fixed} disabled={fixed} onChange={() => toggleLayer(id)} /><Swatch id={id} /><span>{LAYER_STYLE[id].label}{hint && <small>{hint}</small>}</span></label>
            {id === 'lots' && lotNumbersTooFar.value && <button type="button" class="nudge" onClick={() => { zoomToLots.value++ }}>{lotsTooFar.value ? 'Zoom in to see tax lots' : 'Zoom in to see lot numbers'}</button>}
            {isArea(id) && AREA_DRAW[id].fill > 0 && on && <AreaList id={id} />}
          </div>
        )
      })}</fieldset>)}
      <Disclaimer />
    </Menu>
  )
}

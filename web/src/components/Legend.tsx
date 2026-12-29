import { LAYERS, ZONE_GROUPS } from '../../../shared/layers.ts'
import { CATEGORIES } from '../../../shared/types.ts'
import { CATEGORY } from '../categories.ts'
import { BUFFER_COLOR, LAYER_STYLE, PLACE_COLOR, lotsTooFar } from '../layers.ts'
import { enabled, layers, menu, place, setMenu } from '../state.ts'
import { Badge } from './Icon.tsx'
import { Menu } from './Menu.tsx'
import { Swatch } from './Swatch.tsx'

const DOT = CATEGORY.development.color

/** What each mark means, for what is switched on right now. */
export function Legend() {
  if (menu.value !== 'legend') return null
  const kinds = CATEGORIES.filter((c) => enabled.value.has(c)), on = LAYERS.filter((l) => layers.value.has(l) && l !== 'streets')
  return (
    <Menu id="legend" title="Legend">
      <h3>Projects</h3>
      <ul>
        {kinds.map((c) => <li key={c}><Badge category={c} size={26} /><span>{CATEGORY[c].label}</span></li>)}
        {enabled.value.has('development') && (
          <li><svg class="sizes" viewBox="0 0 34 26" aria-hidden="true"><g fill={DOT} stroke="#fff"><circle cx="5" cy="13" r="4" /><circle cx="22" cy="13" r="10" /></g></svg><span>Bigger dot<small>Higher listed value, for building and development</small></span></li>
        )}
        <li><svg class="sizes" viewBox="0 0 34 26" aria-hidden="true"><path d="M2 20 14 6" stroke={CATEGORY.transportation.color} stroke-width="4" stroke-linecap="round" /><path d="M18 5h14v16H18z" fill={CATEGORY.plans.color} fill-opacity=".2" stroke={CATEGORY.plans.color} /></svg><span>Line or shaded area<small>The ground a project covers, in its color</small></span></li>
      </ul>
      {(on.length > 0 || place.value) && <h3>Map layers</h3>}
      <ul>
        {on.map((id) => <li key={id}><Swatch id={id} /><span>{LAYER_STYLE[id].label}<small>{id === 'lots' && lotsTooFar.value ? 'Shows when you zoom in' : LAYER_STYLE[id].hint}</small></span></li>)}
        {place.value && <li><svg class="swatch" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" fill="#e3ebe4" /><circle cx="16" cy="16" r="9" fill={PLACE_COLOR} stroke="#fff" stroke-width="3" /></svg><span>The spot you picked<small>Close in, its lot has a thick blue outline</small></span></li>}
        {place.value && <li><svg class="swatch" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" fill="#e3ebe4" /><circle cx="16" cy="16" r="10" fill={BUFFER_COLOR} fill-opacity=".2" stroke={BUFFER_COLOR} stroke-width="3" /></svg><span>Distance from your spot</span></li>}
      </ul>
      {layers.value.has('zoning') && <><h3>Zoning colors</h3><ul class="zones">{Object.values(ZONE_GROUPS).map((z) => <li key={z.label}><i style={{ background: z.color }} />{z.label}</li>)}</ul></>}
      <p><button type="button" class="linkish" onClick={() => setMenu('layers')}>Change the map layers</button></p>
    </Menu>
  )
}

import { RADII } from '../format.ts'
import { place, radius, radiusOut } from '../state.ts'
import { Icon } from './Icon.tsx'

/** Comes up over the map with an address, tax lot or clicked spot, and stays until it is closed or the spot is cleared, even when a phone's details are put away. */
export function RadiusBar() {
  const here = place.value
  if (!here || !radiusOut.value) return null
  return (
    <section class="radius" aria-label="Search radius">
      <header><p><b>Search radius</b> around {here.label}</p><button type="button" class="icon-btn" aria-label="Hide the search radius" title="Hide this bar. The circle stays." onClick={() => { radiusOut.value = false }}><Icon name="close" size={18} /></button></header>
      <div class="segments" role="group" aria-label="Search radius">{RADII.map(([r, label]) => <button key={r} type="button" aria-pressed={radius.value === r} onClick={() => { radius.value = r }}>{label}</button>)}</div>
    </section>
  )
}

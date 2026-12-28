import type { Category } from '../../../shared/types.ts'
import { CATEGORY, EXTRA, PRIMARY } from '../categories.ts'
import { counts, enabled, permitState, toggle } from '../state.ts'
import { Badge } from './Icon.tsx'

function Row({ c }: { c: Category }) {
  const on = enabled.value.has(c)
  const n = counts.value[c]
  const note = c === 'permits' && permitState.value === 'loading' ? 'Loading…' : c === 'permits' && permitState.value === 'error' ? 'Couldn’t load. Uncheck and try again.' : CATEGORY[c].hint
  return (
    <label class={`layer ${on ? 'on' : ''}`}>
      <input type="checkbox" checked={on} onChange={() => toggle(c)} />
      <Badge category={c} />
      <span class="layer-text"><b>{CATEGORY[c].label}</b><small>{note}</small></span>
      {n !== undefined && <span class="count">{n.toLocaleString('en-US')}</span>}
    </label>
  )
}

export const Layers = () => (
  <fieldset class="layers">
    <legend class="sr">Show on the map</legend>
    {PRIMARY.map((c) => <Row key={c} c={c} />)}
    <details>
      <summary>More project types</summary>
      {EXTRA.map((c) => <Row key={c} c={c} />)}
    </details>
  </fieldset>
)

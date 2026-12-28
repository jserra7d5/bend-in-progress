import type { Feature } from 'geojson'
import { areaInfo } from '../layers.ts'
import { selectArea, selectedArea, showPlace } from '../state.ts'
import { Icon } from './Icon.tsx'
import { Disclaimer } from './Sources.tsx'

/** What is known about one expansion area, considered site or master plan. */
export function AreaView({ layer, feature }: { layer: string; feature: Feature }) {
  const a = areaInfo(feature), at = selectedArea.value?.point
  return (
    <article class="detail">
      <button type="button" class="back" onClick={() => selectArea(null)}><Icon name="back" />Back to the list</button>
      <header><div><p class="kind">{a.status}</p><h2>{a.name}</h2></div></header>
      <p>{a.text}</p>
      <dl class="facts">{a.facts.map(([k, v]) => <div key={k} class={v.length > 26 ? 'wide' : ''}><dt>{k}</dt><dd class={v === 'Not listed' ? 'unlisted' : ''}>{v}</dd></div>)}</dl>
      {layer === 'plans' && <p class="source">These numbers come from summaries of city documents and haven’t been checked against the full text. Plans also change, so confirm them in the documents below. “Not listed” means we didn’t find a number, not that there is none.</p>}
      <div><h3>Where this comes from</h3><ul class="links">{a.links.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a></li>)}</ul></div>
      {at && <div class="actions"><button type="button" class="quiet" onClick={() => void showPlace({ point: at })}><Icon name="pin" size={18} />Tax lot at the spot you clicked</button></div>}
      <Disclaimer />
    </article>
  )
}

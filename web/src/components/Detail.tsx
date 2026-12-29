import { useState } from 'preact/hooks'
import type { Project } from '../../../shared/types.ts'
import { CATEGORY } from '../categories.ts'
import { count, futureFinish, money, when } from '../format.ts'
import { chosenPhoto, imagery, place, select } from '../state.ts'
import { Badge, Icon } from './Icon.tsx'

function Stage({ p }: { p: Project }) {
  if (!p.steps || p.step === undefined) return null
  return (
    <div class="stage" style={{ '--c': CATEGORY[p.category].color }}>
      <h3>Where it stands</h3>
      <ol>
        {p.steps.map((s, i) => <li key={s} class={i < p.step! ? 'done' : i === p.step ? 'now' : ''} aria-current={i === p.step ? 'step' : undefined}><span>{s}</span></li>)}
      </ol>
      {p.status && p.status !== p.steps[p.step] && <p>{p.agency === 'City of Bend' ? 'City' : 'Agency'} status: <b>{p.status}</b></p>}
      {p.percentComplete !== undefined && <p>The city’s dashboard lists it at <b>{p.percentComplete}% complete</b>.</p>}
    </div>
  )
}

function facts(p: Project): [string, string][] {
  const fromPermit = p.filings?.length && p.agency === 'City of Bend'
  const finish = futureFinish(p)
  const filed: [string, string | undefined] = [fromPermit ? 'First filed' : 'Started', p.start && p.start <= new Date().toISOString() ? when(p.start, p.category === 'closures') : undefined]
  const out: [string, string | undefined][] = p.facts ? [...p.facts, ['Neighborhood', p.district], filed] : [
    [fromPermit ? 'Value on permit' : 'Budget', p.budget && p.budget >= 500 ? money(p.budget) : undefined],
    ['Neighborhood', p.district],
    [p.taxlots && p.taxlots.length > 1 ? 'Tax lots' : 'Tax lot', p.taxlots?.slice(0, 6).join(', ')],
    ['Homes', p.units && p.units > 1 ? p.units.toLocaleString('en-US') : undefined],
    ['Size', p.sqft ? `${Math.round(p.sqft).toLocaleString('en-US')} sq ft` : undefined],
    filed,
    [p.category === 'closures' ? 'Ends' : 'Expected finish', finish && when(finish, p.category === 'closures')],
  ]
  return out.filter((f): f is [string, string] => f[1] !== undefined)
}

function CopyLink() {
  const [done, setDone] = useState(false)
  const copy = () => navigator.clipboard.writeText(location.href).then(() => { setDone(true); setTimeout(() => setDone(false), 1800) }, () => prompt('Copy this link', location.href))
  return <button type="button" class="quiet" onClick={copy}><Icon name="link" size={18} />{done ? 'Link copied' : 'Copy link'}</button>
}

export function Detail({ p }: { p: Project }) {
  const [broken, setBroken] = useState(false)
  const [first, ...rest] = p.links
  const camera = p.category === 'cameras'
  return (
    <article class="detail">
      <button type="button" class="back" onClick={() => select(null)}><Icon name="back" />{place.value ? `Back to ${place.value.label}` : 'Back to the list'}</button>
      {p.image && !broken && <img class={camera ? 'hero cam' : 'hero'} src={camera ? `${p.image}?t=${Math.floor(Date.now() / 60_000)}` : p.image} alt={camera ? `Current view from ${p.title}` : ''} onError={() => setBroken(true)} />}
      {camera && broken && <p class="empty">This camera isn’t sending a picture right now.</p>}
      <header>
        <Badge category={p.category} size={36} />
        <div><p class="kind">{p.kind}</p><h2>{p.title}</h2>{p.address && !p.title.includes(p.address) && <p class="addr">{p.address}</p>}</div>
      </header>
      <Stage p={p} />
      {facts(p).length > 0 && <dl class="facts">{facts(p).map(([k, v]) => <div key={k} class={v.length > 26 ? 'wide' : ''}><dt>{k}</dt><dd class={v === 'Not listed' ? 'unlisted' : ''}>{v}</dd></div>)}</dl>}
      {p.category === 'plans' && <p class="source">These numbers come from summaries of city documents and haven’t been checked against the full text. Plans also change, so confirm them in the documents below. “Not listed” means we didn’t find a number, not that there is none.</p>}
      {first && <a class="primary" href={first.url} target="_blank" rel="noopener noreferrer"><span>{first.label}</span><Icon name="out" /></a>}
      {p.summary && <div><h3>What’s planned</h3><p class="lines">{p.summary}</p></div>}
      {p.activity && p.activity.length > 0 && <div><h3>Latest activity</h3><ul class="activity">{p.activity.map((a) => <li key={a.date + a.text}><time dateTime={a.date}>{when(a.date, true)}</time><span>{a.text}</span></li>)}</ul></div>}
      {p.explainer && <div class="explain"><h3>What a “{p.kind}” is</h3><p>{p.explainer}</p></div>}
      {rest.map((l) => <p key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a></p>)}
      {p.contact?.name && <div><h3>Who to ask</h3><p>{p.contact.name}{p.contact.phone && <><br /><a href={`tel:${p.contact.phone}`}>{p.contact.phone}</a></>}{p.contact.email && <><br /><a href={`mailto:${p.contact.email}`}>{p.contact.email}</a></>}</p></div>}
      {p.filings && p.filings.length > 0 && (
        <details class="filings">
          <summary>{count(p.filings.length, p.agency === 'Deschutes County' ? 'county filing' : 'city filing')}</summary>
          <ul>{p.filings.map((f) => <li key={f.number}><a href={f.url} target="_blank" rel="noopener noreferrer">{f.number}</a><span>{f.type}</span><small>{f.status}{f.filed && `, filed ${when(f.filed, true)}`}</small></li>)}</ul>
        </details>
      )}
      <div class="actions">
        {!camera && imagery.value === null && <button type="button" class="quiet" onClick={() => { chosenPhoto.value = 2026 }}><Icon name="pin" size={18} />See it from the air</button>}
        <CopyLink />
      </div>
      <p class="source">From {p.agency}{p.updated && `, updated ${when(p.updated, true)}`}</p>
    </article>
  )
}

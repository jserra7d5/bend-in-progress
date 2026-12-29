import { PARKS_PLAN_URL, ROAD_PLAN_URL } from '../../../shared/links.ts'
import { useEffect, useState } from 'preact/hooks'
import type { Link, SourceStatus } from '../../../shared/types.ts'
import { ago } from '../format.ts'
import { fetchJson, generatedAt, page } from '../state.ts'
import { Page } from './Page.tsx'

/** Shown wherever people read the map, with the way to the originals beside it. */
export const Disclaimer = () => (
  <p class="disclaimer">For general viewing only, not for legal or surveying use.{' '}
    <button type="button" class="linkish" onClick={() => { page.value = 'sources' }}>Sources</button></p>
)

/** Things the map shows but doesn't import. */
const ALSO: (Link & { what: string })[] = [
  { label: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', what: 'Streets, water and parks on the street map, © OpenStreetMap contributors' },
  { label: 'OpenFreeMap', url: 'https://openfreemap.org', what: 'Serves the street map' },
  { label: 'OpenMapTiles', url: 'https://www.openmaptiles.org/', what: 'The street map’s design and layout' },
  { label: 'City of Bend open data', url: 'https://data.bendoregon.gov/', what: 'Aerial photos, and everything else the city publishes' },
  { label: 'Deschutes County DIAL', url: 'https://dial.deschutes.org/', what: 'Official property records' },
  { label: 'Bend Development Code', url: 'https://bend.municipal.codes/BDC', what: 'Zoning rules and adopted master plans. Homes and acres for each plan were gathered by hand from summaries of city documents, linked on that plan' },
  { label: 'Parks district five-year plan', url: PARKS_PLAN_URL, what: 'Park projects that don’t have their own page yet, copied by hand from the plan for 2027 to 2032' },
  { label: 'Deschutes County road plan', url: ROAD_PLAN_URL, what: 'Costs and descriptions of county road projects, copied by hand from the plan for 2027 to 2031' },
]

export function SourcesPage() {
  return page.value === 'sources' ? <Sources /> : null
}

function Sources() {
  const [rows, setRows] = useState<SourceStatus[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => { fetchJson<SourceStatus[]>('/api/sources').then(setRows, () => setFailed(true)) }, [])
  return (
    <Page id="sources" title="Where this comes from">
      <p class="caution">This map is for general viewing. Don’t use it for legal or surveying purposes. Lines can be off, and records can be out of date. For anything that matters, go to the original source below.</p>
      <p>Every project is read directly from the agencies’ own public systems{generatedAt.value && `, last combined ${ago(generatedAt.value)}`}.</p>
      {failed && <p>The source list didn’t load. Close this and try again.</p>}
      <ul>{rows?.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a><small>{s.rows.toLocaleString('en-US')} {s.rows === 1 ? 'record' : 'records'}{s.fetchedAt && `, checked ${ago(s.fetchedAt)}`}{s.error && '. The last check failed, so this is the previous copy.'}</small></li>)}</ul>
      <h3>Also used</h3>
      <ul>{ALSO.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a><small>{l.what}</small></li>)}</ul>
    </Page>
  )
}

import { useEffect, useRef, useState } from 'preact/hooks'
import type { Link, SourceStatus } from '../../../shared/types.ts'
import { ago } from '../format.ts'
import { fetchJson, generatedAt, sourcesOpen } from '../state.ts'

/** Shown wherever people read the map, with the way to the originals beside it. */
export const Disclaimer = ({ class: name = '' }: { class?: string }) => (
  <p class={`disclaimer ${name}`}>For general viewing only, not for legal or surveying use.{' '}
    <button type="button" class="linkish" onClick={() => { sourcesOpen.value = true }}>Sources and links</button></p>
)

/** Things the map shows but doesn't import. */
const ALSO: (Link & { what: string })[] = [
  { label: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', what: 'Streets, water and parks on the base map, drawn by OpenFreeMap' },
  { label: 'City of Bend open data', url: 'https://data.bendoregon.gov/', what: 'Aerial photos, and everything else the city publishes' },
  { label: 'Deschutes County DIAL', url: 'https://dial.deschutes.org/', what: 'Official property records' },
  { label: 'Bend Development Code', url: 'https://bend.municipal.codes/BDC', what: 'Zoning rules and adopted master plans. Homes and acres for each plan were gathered by hand from summaries of city documents, linked on that plan' },
]

export function SourceDialog() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [rows, setRows] = useState<SourceStatus[] | null>(null)
  const [failed, setFailed] = useState(false)
  const open = sourcesOpen.value
  useEffect(() => {
    if (!open) { dialog.current?.close(); return }
    dialog.current?.showModal()
    setFailed(false)
    fetchJson<SourceStatus[]>('/api/sources').then(setRows, () => setFailed(true))
  }, [open])
  const close = () => { sourcesOpen.value = false }
  return (
    <dialog ref={dialog} class="sources" aria-labelledby="sources-title" onClose={close} onClick={(e) => { if (e.target === dialog.current) close() }}>
      <h2 id="sources-title">Where this comes from</h2>
      <p class="caution">This map is for general viewing. Don’t use it for legal or surveying purposes. Lines can be off, and records can be out of date. For anything that matters, go to the original source below.</p>
      <p>Every project is read directly from the agencies’ own public systems{generatedAt.value && `, last combined ${ago(generatedAt.value)}`}.</p>
      {failed && <p>The source list didn’t load. Close this and try again.</p>}
      <ul>{rows?.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a><small>{s.rows.toLocaleString('en-US')} {s.rows === 1 ? 'record' : 'records'}{s.fetchedAt && `, checked ${ago(s.fetchedAt)}`}{s.error && '. The last check failed, so this is the previous copy.'}</small></li>)}</ul>
      <h3>Also used</h3>
      <ul>{ALSO.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a><small>{l.what}</small></li>)}</ul>
      <button type="button" class="quiet" onClick={close}>Close</button>
    </dialog>
  )
}

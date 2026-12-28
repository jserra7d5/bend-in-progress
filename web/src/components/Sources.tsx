import { useRef, useState } from 'preact/hooks'
import type { SourceStatus } from '../../../shared/types.ts'
import { ago } from '../format.ts'
import { generatedAt } from '../state.ts'

export function Sources() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [rows, setRows] = useState<SourceStatus[] | null>(null)
  const [failed, setFailed] = useState(false)
  const open = () => {
    dialog.current?.showModal()
    setFailed(false)
    fetch('/api/sources').then((r) => (r.ok ? r.json() as Promise<SourceStatus[]> : Promise.reject(new Error('bad status')))).then(setRows, () => setFailed(true))
  }
  return (
    <footer>
      <p>An unofficial demo built on public data. Check with the agency before relying on it.{' '}
        <button type="button" class="linkish" onClick={open}>Where this comes from</button></p>
      <dialog ref={dialog} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close() }}>
        <h2>Where this comes from</h2>
        <p>Every project is read directly from the agencies’ own public systems{generatedAt.value && `, last combined ${ago(generatedAt.value)}`}.</p>
        {failed && <p>The source list didn’t load. Close this and try again.</p>}
        <ul>{rows?.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a><small>{s.rows.toLocaleString('en-US')} records{s.fetchedAt && `, checked ${ago(s.fetchedAt)}`}{s.error && '. The last check failed, so this is the previous copy.'}</small></li>)}</ul>
        <form method="dialog"><button class="quiet">Close</button></form>
      </dialog>
    </footer>
  )
}

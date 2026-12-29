import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { SearchHit } from '../../../shared/types.ts'
import { chooseHit, closePlace, menu, phone, runSearch, setMenu } from '../state.ts'
import { Icon } from './Icon.tsx'

export function SearchBox() {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [failed, setFailed] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const settled = useRef('')
  // On a phone the box waits behind its toolbar button.
  const away = phone.value && menu.value !== 'search'
  useLayoutEffect(() => { if (phone.peek() && !away) input.current?.focus() }, [away])

  useEffect(() => {
    const text = q.trim()
    if (text.length < 3 || text === settled.current) { setHits(null); return }
    const ctl = new AbortController()
    const timer = setTimeout(() => {
      runSearch(text, ctl.signal)
        .then((r) => { setHits(r); setFailed(false); setActive(0); setOpen(true) })
        .catch((err: Error) => { if (err.name !== 'AbortError') { setFailed(true); setHits([]); setOpen(true) } })
    }, 90)
    return () => { clearTimeout(timer); ctl.abort() }
  }, [q])

  const choose = (hit: SearchHit) => {
    settled.current = hit.label
    setQ(hit.label); setHits(null); setOpen(false)
    input.current?.blur()
    void chooseHit(hit)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setOpen(false); if (phone.peek()) setMenu(null); return }
    if (!hits?.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((active + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length)
    } else if (e.key === 'Enter') { e.preventDefault(); choose(hits[active]!) }
  }
  const showing = open && hits !== null

  return (
    <div class="search" hidden={away} onFocusOut={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false) }}>
      <Icon name="search" />
      <input
        ref={input} type="text" value={q} placeholder="Address, intersection, lot or project" aria-label="Search an address, intersection, tax lot or project"
        role="combobox" aria-expanded={showing} aria-controls="hits" aria-autocomplete="list" aria-activedescendant={showing && hits.length ? `hit-${active}` : undefined}
        autocomplete="off" spellcheck={false} enterkeyhint="search"
        onInput={(e) => { settled.current = ''; setQ(e.currentTarget.value) }} onFocus={() => setOpen(true)} onKeyDown={onKey}
      />
      {q && <button type="button" class="icon-btn" aria-label="Clear search" onClick={() => { if (settled.current) closePlace(); setQ(''); input.current?.focus() }}><Icon name="close" /></button>}
      {showing && (
        <ul id="hits" role="listbox" class="hits">
          {hits.map((h, i) => (
            <li key={`${h.type}${h.label}${i}`} id={`hit-${i}`} role="option" aria-selected={i === active} onPointerEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(h)}>
              <strong>{h.label}</strong>{h.detail && <span>{h.detail}</span>}
            </li>
          ))}
          {!hits.length && <li class="none" role="option" aria-selected="false">{failed ? 'Search isn’t responding. Try again in a moment.' : /[&/]| and | at /i.test(q) ? 'We can’t find those two streets meeting. Try just their names, like Wall & Greenwood.' : 'No matches in Bend. Try just the house number and street name.'}</li>}
        </ul>
      )}
    </div>
  )
}

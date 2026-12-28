import { useEffect, useRef, useState } from 'preact/hooks'
import { activeCount, type Facet, facetCounts, type Filter, STAGES, type Stage } from '../../../shared/filter.ts'
import { CATEGORIES } from '../../../shared/types.ts'
import { CATEGORY } from '../categories.ts'
import { count, money, when } from '../format.ts'
import { candidates, clearFilter, counts, enabled, filter, filtersOpen, frameResults, inView, layersOpen, permitState, setFilter, showLayers, tableOpen, toggle, visible } from '../state.ts'
import { Icon } from './Icon.tsx'

export function Tools() {
  const n = activeCount(filter.value)
  return (
    <div class="tools">
      <button type="button" class="quiet" aria-haspopup="dialog" onClick={() => { filtersOpen.value = true }}><Icon name="filter" size={18} />Filters{n > 0 && <span class="bubble">{n}</span>}</button>
      <button type="button" class="quiet" aria-pressed={tableOpen.value} onClick={() => { tableOpen.value = !tableOpen.value }}><Icon name="table" size={18} />Table</button>
      <button type="button" class="quiet" aria-expanded={layersOpen.value} aria-pressed={layersOpen.value} onClick={() => showLayers(!layersOpen.value)}><Icon name="layers" size={18} />Layers</button>
    </div>
  )
}

const range = (lo: string | undefined, hi: string | undefined) => (lo && hi ? `${lo} to ${hi}` : lo ? `${lo} or later` : `up to ${hi}`)

function chips(f: Filter): { label: string; clear: Partial<Filter> }[] {
  const out: { label: string; clear: Partial<Filter> }[] = []
  if (f.q.trim()) out.push({ label: `“${f.q.trim()}”`, clear: { q: '' } })
  for (const facet of ['stages', 'kinds', 'districts', 'agencies'] as const)
    for (const v of f[facet]) out.push({ label: facet === 'stages' ? STAGES[v as Stage] : v, clear: { [facet]: f[facet].filter((x) => x !== v) } })
  if (f.minValue !== undefined || f.maxValue !== undefined)
    out.push({ label: f.minValue === undefined ? `Up to ${money(f.maxValue!)}` : f.maxValue === undefined ? `${money(f.minValue)} or more` : `${money(f.minValue)} to ${money(f.maxValue)}`, clear: { minValue: undefined, maxValue: undefined } })
  if (f.minUnits !== undefined) out.push({ label: `${f.minUnits}+ homes`, clear: { minUnits: undefined } })
  if (f.minSqft !== undefined) out.push({ label: `${f.minSqft.toLocaleString('en-US')}+ sq ft`, clear: { minSqft: undefined } })
  if (f.startFrom || f.startTo) out.push({ label: `Filed ${range(f.startFrom && when(f.startFrom, true), f.startTo && when(f.startTo, true))}`, clear: { startFrom: undefined, startTo: undefined } })
  if (f.finishFrom || f.finishTo) out.push({ label: `Finishing ${range(f.finishFrom?.toString(), f.finishTo?.toString())}`, clear: { finishFrom: undefined, finishTo: undefined } })
  return out
}

export function ActiveFilters() {
  const list = chips(filter.value)
  if (!list.length) return null
  return (
    <div class="chips" aria-label="Active filters">
      {list.map((c) => <button key={c.label} type="button" aria-label={`Remove filter: ${c.label}`} onClick={() => setFilter(c.clear)}>{c.label}<Icon name="close" size={14} /></button>)}
      <button type="button" class="linkish" onClick={clearFilter}>Clear all</button>
    </div>
  )
}

function FacetList({ title, facet, label = (v) => v, order, searchable }: { title: string; facet: Facet; label?: (v: string) => string; order?: string[]; searchable?: boolean }) {
  const [find, setFind] = useState('')
  const f = filter.value
  const n = facetCounts(candidates.value, f, facet)
  const chosen = new Set(f[facet])
  const values = (order ?? [...new Set([...n.keys(), ...chosen])].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0) || a.localeCompare(b)))
    .filter((v) => (n.has(v) || chosen.has(v)) && label(v).toLowerCase().includes(find.toLowerCase()))
  const flip = (v: string) => setFilter({ [facet]: chosen.has(v) ? f[facet].filter((x) => x !== v) : [...f[facet], v] })
  return (
    <fieldset class="facet">
      <legend>{title}</legend>
      {searchable && <input type="text" class="field" placeholder={`Find in ${title.toLowerCase()}`} aria-label={`Find in ${title.toLowerCase()}`} value={find} onInput={(e) => setFind(e.currentTarget.value)} />}
      <div class="options">
        {values.map((v) => <label key={v}><input type="checkbox" checked={chosen.has(v)} onChange={() => flip(v)} /><span>{label(v)}</span><small>{(n.get(v) ?? 0).toLocaleString('en-US')}</small></label>)}
        {!values.length && <p class="empty">Nothing to choose with the other filters set.</p>}
      </div>
    </fieldset>
  )
}

function NumberField({ label, k, step }: { label: string; k: 'minValue' | 'maxValue' | 'minUnits' | 'minSqft' | 'finishFrom' | 'finishTo'; step?: number }) {
  return <label class="num"><span>{label}</span><input class="field" type="number" inputMode="numeric" min={0} step={step} value={filter.value[k] ?? ''} onInput={(e) => { const v = e.currentTarget.valueAsNumber; setFilter({ [k]: Number.isFinite(v) ? v : undefined }) }} /></label>
}
const DateField = ({ label, k }: { label: string; k: 'startFrom' | 'startTo' }) => (
  <label class="num"><span>{label}</span><input class="field" type="date" value={filter.value[k] ?? ''} onChange={(e) => setFilter({ [k]: e.currentTarget.value || undefined })} /></label>
)

export function FilterDialog() {
  const el = useRef<HTMLDialogElement>(null)
  const open = filtersOpen.value
  useEffect(() => { if (open) el.current?.showModal(); else el.current?.close() }, [open])
  const close = () => { filtersOpen.value = false }
  // Don't leave someone looking at an empty patch of map when the matches are elsewhere.
  const show = () => { close(); if (!inView.value.length && visible.value.length) frameResults.value++ }
  const f = filter.value
  return (
    <dialog ref={el} class="filters" aria-labelledby="filters-title" onClose={close} onClick={(e) => { if (e.target === el.current) close() }}>
      {open && (
        <div class="filters-box">
          <header><h2 id="filters-title">Filter projects</h2><button type="button" class="icon-btn" aria-label="Close filters" onClick={close}><Icon name="close" /></button></header>
          <div class="filters-body">
            <label class="num wide"><span>Contains these words</span><input class="field" type="text" value={f.q} placeholder="Title, description, filing number, tax lot or address" onInput={(e) => setFilter({ q: e.currentTarget.value })} /></label>
            <fieldset class="facet"><legend>Category</legend>
              <div class="options">{CATEGORIES.map((c) => <label key={c}><input type="checkbox" checked={enabled.value.has(c)} onChange={() => toggle(c)} /><span>{CATEGORY[c].label}</span><small>{c === 'permits' && permitState.value === 'loading' ? 'Loading…' : counts.value[c]?.toLocaleString('en-US') ?? ''}</small></label>)}</div>
            </fieldset>
            <FacetList title="Stage" facet="stages" label={(v) => STAGES[v as Stage] ?? v} order={Object.keys(STAGES)} />
            <FacetList title="Project type" facet="kinds" searchable />
            <FacetList title="Neighborhood" facet="districts" searchable />
            <fieldset class="facet"><legend>Size</legend>
              <div class="pair"><NumberField label="Value from ($)" k="minValue" step={100000} /><NumberField label="Value to ($)" k="maxValue" step={100000} /></div>
              <div class="pair"><NumberField label="Homes, at least" k="minUnits" /><NumberField label="Square feet, at least" k="minSqft" step={1000} /></div>
            </fieldset>
            <fieldset class="facet"><legend>Dates</legend>
              <div class="pair"><DateField label="Filed or started from" k="startFrom" /><DateField label="Filed or started to" k="startTo" /></div>
              <div class="pair"><NumberField label="Finishing from (year)" k="finishFrom" /><NumberField label="Finishing to (year)" k="finishTo" /></div>
            </fieldset>
            <FacetList title="Agency" facet="agencies" />
            <p class="note">A project that doesn’t list a value, size or date is left out when you filter on it.</p>
          </div>
          <footer><button type="button" class="linkish" disabled={!activeCount(f)} onClick={clearFilter}>Clear all</button><button type="button" class="quiet" onClick={() => { tableOpen.value = true; show() }}>View as table</button><button type="button" class="primary" onClick={show}>Show {count(visible.value.length, 'project')}</button></footer>
        </div>
      )}
    </dialog>
  )
}

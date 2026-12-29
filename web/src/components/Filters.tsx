import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { activeCount, type Facet, facetCounts, type Filter, STAGES, type Stage } from '../../../shared/filter.ts'
import { CATEGORIES } from '../../../shared/types.ts'
import { CATEGORY } from '../categories.ts'
import { count, money, when } from '../format.ts'
import { candidates, clearFilter, counts, enabled, filter, frameResults, inView, menu, permitState, setFilter, setMenu, showList, toggle, visible } from '../state.ts'
import { Icon } from './Icon.tsx'
import { Menu } from './Menu.tsx'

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

/** One kind of filter, folded to its name and what is chosen in it. */
const Section = ({ title, chosen, children }: { title: string; chosen?: string | false; children: ComponentChildren }) => (
  <details class="facet"><summary><span>{title}</span>{chosen && <small>{chosen}</small>}</summary>{children}</details>
)

function FacetList({ title, facet, label = (v) => v, order, searchable }: { title: string; facet: Facet; label?: (v: string) => string; order?: string[]; searchable?: boolean }) {
  const [find, setFind] = useState('')
  const f = filter.value
  const n = facetCounts(candidates.value, f, facet)
  const chosen = new Set(f[facet])
  const values = (order ?? [...new Set([...n.keys(), ...chosen])].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0) || a.localeCompare(b)))
    .filter((v) => (n.has(v) || chosen.has(v)) && label(v).toLowerCase().includes(find.toLowerCase()))
  const flip = (v: string) => setFilter({ [facet]: chosen.has(v) ? f[facet].filter((x) => x !== v) : [...f[facet], v] })
  return (
    <Section title={title} chosen={chosen.size > 0 && `${chosen.size} chosen`}>
      {searchable && <input type="text" class="field" placeholder={`Find in ${title.toLowerCase()}`} aria-label={`Find in ${title.toLowerCase()}`} value={find} onInput={(e) => setFind(e.currentTarget.value)} />}
      {facet === 'kinds' && !enabled.value.has('permits') && <button type="button" class="quiet" onClick={() => toggle('permits')}>Include ADUs and small permits</button>}
      <div class="options">
        {values.map((v) => <label key={v}><input type="checkbox" checked={chosen.has(v)} onChange={() => flip(v)} /><span>{label(v)}</span><small>{(n.get(v) ?? 0).toLocaleString('en-US')}</small></label>)}
        {!values.length && <p class="empty">Nothing to choose with the other filters set.</p>}
      </div>
    </Section>
  )
}

function NumberField({ label, k, step }: { label: string; k: 'minValue' | 'maxValue' | 'minUnits' | 'minSqft' | 'finishFrom' | 'finishTo'; step?: number }) {
  return <label class="num"><span>{label}</span><input class="field" type="number" inputMode="numeric" min={0} step={step} value={filter.value[k] ?? ''} onInput={(e) => { const v = e.currentTarget.valueAsNumber; setFilter({ [k]: Number.isFinite(v) ? v : undefined }) }} /></label>
}
const DateField = ({ label, k }: { label: string; k: 'startFrom' | 'startTo' }) => (
  <label class="num"><span>{label}</span><input class="field" type="date" value={filter.value[k] ?? ''} onChange={(e) => setFilter({ [k]: e.currentTarget.value || undefined })} /></label>
)

export function FilterMenu() {
  if (menu.value !== 'filters') return null
  const show = () => {
    setMenu(null)
    showList()
    // Don't leave someone looking at an empty patch of map when the matches are elsewhere.
    if (!inView.value.length && visible.value.length) frameResults.value++
  }
  const f = filter.value
  const footer = <><button type="button" class="linkish" disabled={!activeCount(f)} onClick={clearFilter}>Clear all</button><button type="button" class="primary" onClick={show}>List {count(visible.value.length, 'project')}</button></>
  return (
    <Menu id="filters" title="Filter projects" footer={footer}>
      <label class="num wide"><span>Contains these words</span><input class="field" type="text" value={f.q} placeholder="Title, description, filing number, tax lot or address" onInput={(e) => setFilter({ q: e.currentTarget.value })} /></label>
      <Section title="Category" chosen={`${enabled.value.size} of ${CATEGORIES.length}`}>
        <div class="options">{CATEGORIES.map((c) => <label key={c}><input type="checkbox" checked={enabled.value.has(c)} onChange={() => toggle(c)} /><span>{CATEGORY[c].label}</span><small>{c === 'permits' && permitState.value === 'loading' ? 'Loading…' : counts.value[c]?.toLocaleString('en-US') ?? ''}</small></label>)}</div>
      </Section>
      <FacetList title="Stage" facet="stages" label={(v) => STAGES[v as Stage] ?? v} order={Object.keys(STAGES)} />
      <FacetList title="Project type" facet="kinds" searchable />
      <FacetList title="Neighborhood" facet="districts" searchable />
      <Section title="Size" chosen={[f.minValue, f.maxValue, f.minUnits, f.minSqft].some((v) => v !== undefined) && 'In use'}>
        <div class="pair"><NumberField label="Value from ($)" k="minValue" step={100000} /><NumberField label="Value to ($)" k="maxValue" step={100000} /></div>
        <div class="pair"><NumberField label="Homes, at least" k="minUnits" /><NumberField label="Square feet, at least" k="minSqft" step={1000} /></div>
      </Section>
      <Section title="Dates" chosen={[f.startFrom, f.startTo, f.finishFrom, f.finishTo].some((v) => v !== undefined) && 'In use'}>
        <div class="pair"><DateField label="Filed or started from" k="startFrom" /><DateField label="Filed or started to" k="startTo" /></div>
        <div class="pair"><NumberField label="Finishing from (year)" k="finishFrom" /><NumberField label="Finishing to (year)" k="finishTo" /></div>
      </Section>
      <FacetList title="Agency" facet="agencies" />
      <p class="note">A project that doesn’t list a value, size or date is left out when you filter on it.</p>
    </Menu>
  )
}

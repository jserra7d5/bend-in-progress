import { useState } from 'preact/hooks'
import type { Project } from '../../../shared/types.ts'
import { count, miles, money } from '../format.ts'
import { inView, select } from '../state.ts'
import { Badge } from './Icon.tsx'

const PAGE = 40

export function Rows({ items }: { items: { p: Project; miles?: number }[] }) {
  const [limit, setLimit] = useState(PAGE)
  return (
    <>
      <ul class="rows">
        {items.slice(0, limit).map(({ p, miles: d }) => (
          <li key={p.id}>
            <button type="button" onClick={() => select(p.id)}>
              <Badge category={p.category} size={28} />
              <span class="row-text"><b>{p.title}</b><small>{[p.title.toLowerCase().includes(p.kind.toLowerCase()) ? undefined : p.kind, p.steps?.[p.step ?? 0] ?? p.status].filter(Boolean).join(' · ')}</small></span>
              <span class="row-side">{d !== undefined ? miles(d) : p.budget && p.budget >= 1000 ? money(p.budget) : ''}</span>
            </button>
          </li>
        ))}
      </ul>
      {items.length > limit && <button type="button" class="more" onClick={() => setLimit(limit + PAGE * 2)}>Show more ({(items.length - limit).toLocaleString('en-US')} left)</button>}
    </>
  )
}

export function InView() {
  const items = inView.value
  return (
    <section>
      <h2>{count(items.length, 'project')} in view</h2>
      {items.length ? <Rows items={items.map((p) => ({ p }))} /> : <p class="empty">Nothing here with these boxes checked. Zoom out, or check another box above.</p>}
    </section>
  )
}

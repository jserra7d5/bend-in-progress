import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { listOut, phone, place, selectedArea, selectedId, sheet, type SheetSnap } from '../state.ts'
import { Icon } from './Icon.tsx'

const ORDER: SheetSnap[] = ['peek', 'half', 'full']

/** A side panel on a laptop; a drag-up sheet on a phone. */
export function Panel({ children }: { children: ComponentChildren }) {
  const el = useRef<HTMLElement>(null)
  const drag = useRef<{ y: number; top: number; t: number; moved: boolean } | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const view = selectedId.value ?? selectedArea.value?.key ?? place.value?.label ?? ''
  useLayoutEffect(() => { body.current?.scrollTo(0, 0) }, [view])

  const down = (e: PointerEvent) => {
    drag.current = { y: e.clientY, top: el.current!.getBoundingClientRect().top, t: e.timeStamp, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const moveTo = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.y
    if (Math.abs(dy) > 4) d.moved = true
    if (d.moved) { el.current!.style.transition = 'none'; el.current!.style.transform = `translateY(${Math.max(0, d.top + dy - (innerHeight - el.current!.offsetHeight))}px)` }
  }
  const up = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    el.current!.style.transition = ''; el.current!.style.transform = ''
    const i = ORDER.indexOf(sheet.value)
    if (!d.moved) { sheet.value = sheet.value === 'half' ? 'full' : 'half'; return }
    const dy = e.clientY - d.y, flick = Math.abs(dy) / Math.max(1, e.timeStamp - d.t) > 0.5
    if (flick) { sheet.value = ORDER[Math.min(2, Math.max(0, i + (dy < 0 ? 1 : -1)))]!; return }
    const top = (d.top + dy) / innerHeight
    sheet.value = top < 0.3 ? 'full' : top < 0.7 ? 'half' : 'peek'
  }
  const tucked = phone.value && !listOut.value
  return (
    <aside ref={el} class={`panel ${sheet.value} ${tucked ? 'tucked' : ''}`} inert={tucked} aria-label="Projects">
      <button type="button" class="grip" aria-label="Resize the project list" onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={() => { drag.current = null; el.current!.style.transform = ''; el.current!.style.transition = '' }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sheet.value = sheet.value === 'half' ? 'full' : 'half' } }}><span /></button>
      <button type="button" class="tuck" onClick={() => { listOut.value = false }}><Icon name="back" size={16} />Hide</button>
      <div class="panel-body" ref={body}>{children}</div>
    </aside>
  )
}

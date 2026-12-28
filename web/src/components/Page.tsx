import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { page, type PageId } from '../state.ts'
import { Icon } from './Icon.tsx'

/** Something to read, over the map: the sources or the tips. The close button comes first, or opening would scroll down to it. */
export function Page({ id, title, children }: { id: PageId; title: string; children: ComponentChildren }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  const close = () => { page.value = null }
  return (
    <dialog ref={dialog} class={id} aria-labelledby="page-title" onClose={close} onClick={(e) => { if (e.target === dialog.current) close() }}>
      <header><h2 id="page-title">{title}</h2><button type="button" class="icon-btn" aria-label={`Close ${title.toLowerCase()}`} onClick={close}><Icon name="close" /></button></header>
      {children}
    </dialog>
  )
}

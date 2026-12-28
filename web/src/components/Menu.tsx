import type { ComponentChildren } from 'preact'
import { menu, type MenuId, setMenu } from '../state.ts'
import { Icon } from './Icon.tsx'

/** A box that drops down from the toolbar. Only one is open at a time. */
export function Menu({ id, title, children, footer }: { id: MenuId; title: string; children: ComponentChildren; footer?: ComponentChildren }) {
  if (menu.value !== id) return null
  return (
    <section class={`menu ${id}`} aria-label={title}>
      <header><h2>{title}</h2><button type="button" class="icon-btn" aria-label={`Close ${title.toLowerCase()}`} onClick={() => setMenu(null)}><Icon name="close" size={18} /></button></header>
      <div class="menu-body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </section>
  )
}

import type { Category } from '../../../shared/types.ts'
import { CATEGORY } from '../categories.ts'

export const Badge = ({ category, size = 32 }: { category: Category; size?: number }) => (
  <span class="badge" style={{ background: CATEGORY[category].color, width: `${size}px`, height: `${size}px` }} aria-hidden="true">
    <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6}><path fill="#fff" fill-rule="evenodd" d={CATEGORY[category].glyph} /></svg>
  </span>
)

const PATHS = {
  filter: 'M4 6h16M7 12h10M10 18h4',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  table: 'M4 5h16v14H4zM4 10h16M4 14.500h16M10 10v9',
  down: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  layers: 'M12 3 3 8l9 5 9-5zM3.500 12.500 12 17l8.500-4.500M3.500 16.800 12 21.300l8.500-4.500',
  legend: 'M4 5h5v5H4zM4 14h5v5H4zM13 7.500h7M13 16.500h7',
  map: 'M9 4 3 6.500V20l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20',
  camera: 'M4 7.500h3.500L9 5h6l1.500 2.500H20V19H4zM12 9.800a3.200 3.200 0 1 0 0 6.400 3.200 3.200 0 0 0 0-6.400z',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500 20.500 20.500',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M14.500 5.500 8 12l6.500 6.500',
  target: 'M12 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12M12 2v4M12 18v4M2 12h4M18 12h4M12 11.500v1',
  radius: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 0 0 0-17M12 11.950v.1M14.500 9.500l3.500-3.500',
  drag: 'M12 3v18M8.500 6.500 12 3l3.500 3.500M8.500 17.500 12 21l3.500-3.500',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 11v5M12 7.500v.01',
  out: 'M9 5H5v14h14v-4M13 4h7v7M20 4l-9 9',
  play: 'M8 5.500v13l10-6.500z',
  pause: 'M8.500 6v12M15.500 6v12',
  pin: 'M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11zM12 12.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600z',
  link: 'M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1',
} as const

export type IconName = keyof typeof PATHS
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)

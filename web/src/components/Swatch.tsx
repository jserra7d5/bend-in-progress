import type { ComponentChildren } from 'preact'
import type { AreaLayerId, LayerId } from '../../../shared/layers.ts'
import { AREA_DRAW, LAYER_STYLE } from '../layers.ts'

/** Outlines are drawn from the same numbers the maps use. */
function areaArt(id: AreaLayerId) {
  const { edge, width, fill, dash } = AREA_DRAW[id], { color } = LAYER_STYLE[id], corner = 'M34 7H11Q7 7 7 11V34'
  return <><rect width="32" height="32" fill="#e3ebe4" />{fill > 0 && <path d={`${corner}H34z`} fill={color} fill-opacity={fill + 0.1} />}<g fill="none"><path d={corner} stroke={edge} stroke-width={width + 3} /><path d={corner} stroke={color} stroke-width={width} stroke-dasharray={dash?.map((n) => n * width).join(' ')} /></g></>
}

/** A small piece of map showing each layer as it is drawn. */
const ART: Record<LayerId, ComponentChildren> = {
  // Two street signs on a post.
  streets: <><rect width="32" height="32" fill="#e3ebe4" /><path d="M16 5v27" stroke="#5b6862" stroke-width="2.500" /><rect x="3" y="6" width="24" height="8" rx="1.500" fill="#0b6b3a" /><path d="M7 10h16" stroke="#fff" stroke-width="2" /><path d="M8 17h18l3 3.500-3 3.500H8z" fill="#0b6b3a" /><path d="M12 20.500h12" stroke="#fff" stroke-width="2" /></>,
  lots: <><rect width="32" height="32" fill="#fff" /><path d="M0 13 32 9M0 23l32-4M10 0v11.700M21 0v10.300M7 22.100V32M17 20.900V32M26 19.800V32" fill="none" stroke="#d6006c" stroke-width="2" /></>,
  districts: <><rect width="32" height="32" fill="#e3ebe4" /><g fill="none" stroke-linejoin="round"><path d="M-2 9l11 3 4 9 10-2 4-8 7-3M13 21l-2 13" stroke="#17130a" stroke-width="6.500" /><path d="M-2 9l11 3 4 9 10-2 4-8 7-3M13 21l-2 13" stroke="#ffb000" stroke-width="3" /></g></>,
  zoning: <><rect width="32" height="32" fill="#f5c518" /><path d="M17-1 14 14 33 17V-1z" fill="#ff8fc7" /><path d="M14 14 11 33h22V17z" fill="#2f9be0" /><path d="M17-1 14 14 11 33M14 14l19 3" fill="none" stroke="#fff" stroke-width="1.800" /></>,
  'city-limits': areaArt('city-limits'), ugb: areaArt('ugb'), expansion: areaArt('expansion'), considered: areaArt('considered'), places: areaArt('places'),
}
export const Swatch = ({ id }: { id: LayerId }) => <svg class="swatch" viewBox="0 0 32 32" aria-hidden="true">{ART[id]}</svg>

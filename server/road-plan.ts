import { ROAD_PLAN_URL } from '../shared/links.ts'
/**
 * Costs and descriptions for county road projects, copied by hand in December 2026 from the county's
 * Road Capital Improvement Plan for fiscal years 2027–2031 (April 29, 2026). The county's map data has only
 * names, years and places. Keyed by the county's own name for each project. Update with each new plan.
 */
export const roadPlanUrl = (page: number): string => `${ROAD_PLAN_URL}#page=${page}`

const OVERLAY = 'New asphalt over the worn surface, with new striping.'
export const ROAD_PLAN: Record<string, { cost: number; page: number; text: string }> = {
  'TUMALO RESERVOIR RD: O.B. RILEY RD TO SISEMORE RD': { cost: 5_326_159, page: 22, text: 'Widens the road for paved shoulder bikeways, repaves it between Johnson Road and Sisemore Road, and adds signs, striping and barriers for safety.' },
  'SKYLINE RANCH RD: CENTURY DR TO CITY LIMITS': { cost: 1_370_000, page: 37, text: 'Rebuilds the pavement in the roundabout at Metolius Drive and brings the sidewalk ramps up to today’s accessibility rules.' },
  'WARD RD: STEVENS RD TO GOSNEY RD': { cost: 1_700_000, page: 45, text: OVERLAY },
  'HAMEHOOK RD': { cost: 1_400_000, page: 47, text: OVERLAY },
  'BYRAM RD': { cost: 700_000, page: 49, text: `${OVERLAY} Some spots are rebuilt to full depth.` },
  'ARNOLD MARKET RD': { cost: 1_000_000, page: 53, text: OVERLAY },
  'LARSEN RD': { cost: 700_000, page: 55, text: OVERLAY },
  'BILLADEAU RD': { cost: 700_000, page: 57, text: OVERLAY },
  'O.B. RILEY RD: CITY LIMITS TO US20': { cost: 2_000_000, page: 63, text: OVERLAY },
}

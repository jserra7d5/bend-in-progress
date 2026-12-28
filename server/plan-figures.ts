import type { Link } from '../shared/types.ts'

/**
 * Homes and acreage for each master plan. The city's map data has only outlines, so these were copied
 * by hand in December 2026 from search summaries of the documents linked beside them. Nobody has yet
 * checked them against the full text: the city's file server and code site refuse automated visits. Leave out what a document doesn't say;
 * the page then shows "Not listed". Update a plan here when the city amends it.
 */
export interface PlanFigures {
  acres?: number
  homes?: {
    /** Exactly what the document promises: "at least", "up to" or a planned total. */
    total: string
    short: string
    /** Planned homes by type; add up to `planned`. */
    planned?: number
    mix?: [type: string, homes: number][]
    detail?: string
  }
  commercial?: string
  industrial?: string
  schools?: string
  parks?: string
  note?: string
  links: Link[]
}

const granicus = (label: string, view: number, clip: number, meta: number): Link => ({ label, url: `https://bend.granicus.com/MetaViewer.php?view_id=${view}&clip_id=${clip}&meta_id=${meta}` })
const code = (section: string): Link => ({ label: `Bend Development Code ${section}`, url: `https://bend.municipal.codes/BDC/${section}` })
const city = (label: string, path: string): Link => ({ label, url: `https://bendoregon.gov/${path}` })
const upload = (label: string, path: string): Link => city(label, `wp-content/uploads/${path}`)

const STEVENS_NEWS = 'news/bend-development-code-amendment-to-adopt-the-stevens-ranch-major-community-master-plan-effective-10-1-21/'

/** Keyed by plan name without "Master Plan" wording, as `planName` returns it. */
export const PLAN_FIGURES: Record<string, PlanFigures> = {
  'Caldera Ranch': {
    acres: 93,
    homes: { total: 'At least 716', short: '716+ homes', planned: 716, mix: [['detached homes', 366], ['middle housing homes', 120], ['apartments', 230]] },
    commercial: '2.6 acres', parks: '9.2 acres of open space, including a 4.5-acre neighborhood park',
    note: 'These numbers come from its request to join the urban growth boundary.',
    links: [upload('City memo on Caldera Ranch, July 2026', '2026/07/Caldera-Ranch-Transmittal-Memo.pdf')],
  },
  Caraway: {
    acres: 149.88,
    homes: { total: 'About 593', short: 'about 593 homes', planned: 593, mix: [['detached homes', 333], ['townhomes', 68], ['middle housing homes and apartments', 192]] },
    commercial: 'Almost 19 acres', industrial: 'About 22 acres industrial and 20 acres mixed employment', parks: 'About 17.6 acres of open space',
    links: [upload('Ordinance NS-2486', '2025/12/2486.pdf')],
  },
  Cavvy: {
    acres: 45.2, note: 'First filed as the Union Master Plan.',
    links: [{ label: 'City file PLSPD20250374', url: 'https://cityview.ci.bend.or.us/Portal/Planning/StatusReference?referenceNumber=PLSPD20250374' }],
  },
  'Discovery West': {
    acres: 245,
    homes: { total: 'Up to 650', short: 'up to 650 homes', detail: 'At least 9% attached homes and 21% apartments, duplexes or triplexes' },
    commercial: '7 acres', industrial: '14 acres of mixed employment', parks: 'About 40 acres of parks and open space',
    note: 'Figures are from the 2019 plan. A 2022 change moved 59 more apartments, duplexes or triplexes here from Treeline.',
    links: [granicus('Discovery West findings, 2019', 9, 509, 31745), upload('Master plan hearing slides, 2019', '2025/12/DWMasterPlanHearing3.11.19.pdf'), city('City notice of the 2022 change', 'news/modifications-to-the-treeline-master-plan-and-the-discovery-west-master-plan-effective-2-18-22/')],
  },
  Easton: {
    acres: 123.4,
    homes: { total: 'At least 720', short: '720+ homes', detail: 'At least 244 must be townhomes, duplexes to fourplexes, or apartments' },
    commercial: '10 acres', schools: '10 acres for an elementary school', parks: '13.1 acres of open space, including a 5.3-acre neighborhood park',
    links: [code('2.7.4150'), granicus('City report on the 2021 expansion', 11, 655, 50087)],
  },
  'Gateway North': {
    acres: 52,
    homes: { total: 'At least 380', short: '380+ homes' },
    industrial: 'The whole site is zoned mixed employment, which allows homes, shops and workplaces',
    links: [upload('Ordinance NS-2459', '2025/12/2459.pdf')],
  },
  'Legacy Village': {
    acres: 260.6,
    homes: { total: '2,487', short: '2,487 homes', detail: 'The 1,601 market-rate homes include 267 townhomes and 561 apartments and plexes. Most of the rest are on land set aside for affordable housing.' },
    commercial: '5.3 acres', industrial: '7 acres of mixed employment', parks: '39.5 acres, including a 23-acre community park',
    note: 'This is the Stevens Road Tract.',
    links: [upload('City staff report, January 2026', '2026/01/PLSPD20250647-PLTEXT20250648-Staff-Recommendation-to-PC.pdf'), upload('Planning Commission minutes, February 2026', '2026/02/Planning-Commission-Minutes-2.9.26.pdf')],
  },
  'Parkside Place': {
    acres: 37.1,
    homes: { total: '346', short: '346 homes', detail: 'The city says 40% are designated affordable' },
    parks: 'Over 5 acres of open space, including a 4-acre park',
    links: [city('City news on the approval', 'news/bend-city-council-approves-master-plan-for-affordable-housing-pilot/'), upload('Ordinance NS-2466', '2025/12/2466.pdf')],
  },
  Petrosa: {
    acres: 189.1,
    homes: { total: 'At least 1,100', short: '1,100+ homes', detail: 'At least 110 attached homes and 440 apartments or plexes' },
    commercial: '19.8 acres', schools: '10 acres for an elementary school', parks: 'About 22 acres of open space, including a 5.3-acre neighborhood park',
    links: [code('2.7.3950'), granicus('Draft code for the plan, 2019', 11, 538, 35806), granicus('City report on the 2021 expansion', 23, 637, 46813)],
  },
  Ponderosa: {
    acres: 40.7,
    homes: { total: '371', short: '371 homes', planned: 371, mix: [['detached homes', 135], ['townhomes', 42], ['apartments', 194]] },
    commercial: '3 acres, plus 2 acres of mixed-use neighborhood zoning', parks: '4.5 acres of open space',
    links: [granicus('Findings for the Ponderosa plan, 2025', 9, 831, 84127), upload('Planning Commission minutes, January 2025', '2025/12/01-13-25-Approved-Planning-Commission-Minutes.pdf')],
  },
  'Shevlin West': {
    acres: 40,
    homes: { total: '116', short: '116 homes', planned: 116, mix: [['detached homes', 116]] },
    parks: '4 acres of open space, including a 3.5-acre park',
    links: [upload('Ordinance NS-2357', '2025/12/2357-2.pdf')],
  },
  'Stevens Ranch': {
    acres: 375.4,
    homes: { total: 'About 1,710', short: 'about 1,710 homes', planned: 1710, mix: [['detached homes', 650], ['townhomes', 359], ['apartments and plexes', 701]] },
    commercial: 'About 46 acres', industrial: 'About 93 acres, including one 50-acre lot', schools: 'About 21 acres for an elementary school', parks: 'About 43.7 acres of open space',
    note: 'Figures are from the 2021 plan. The city amended it in 2024 and again in September 2026.',
    links: [city('City notice of the 2021 plan', STEVENS_NEWS), granicus('City memo, 2021', 11, 656, 50481), code('2.7.4210')],
  },
  'Stone Creek': {
    commercial: '1.8 acres', schools: '11.3 acres', parks: '6.1 acres',
    note: 'Acres are from the city’s map of the plan. In 2025 about 1.1 acres of the school site became land for apartments.',
    links: [upload('Ordinance NS-2223', '2025/12/2223-Ord-Stone-Creek.pdf')],
  },
  Talline: {
    acres: 68.2,
    homes: { total: 'At least 190', short: '190+ homes', detail: 'At least 20 townhomes and 35 apartments or plexes' },
    commercial: '8 acres',
    links: [code('2.7.4410')],
  },
  'Timber Yards': {
    acres: 32,
    homes: { total: 'About 1,000 to 1,350', short: '1,000 to 1,350 homes', detail: 'All apartments or mixed-use buildings. The 2023 plan had 1,600.' },
    commercial: 'The 2023 plan had 70,000 sq ft of shops, 120,000 sq ft of offices and a 180-room hotel. A 2026 change cut the shops and offices',
    parks: '3.2 acres',
    links: [upload('City staff report on the 2026 change', '2026/03/Exhibit-A-PLTEXT20250679-Staff-Recommendation-to-PC.pdf'), city('City newsletter, June 2023', 'news/bend-current-newsletter-for-the-community-june-2023/')],
  },
  Treeline: {
    acres: 60,
    homes: { total: 'Up to 142', short: 'up to 142 homes', detail: 'Up to 65 in the 2020 plan, with at least 12 townhomes, and 77 added in 2022, with 16 townhomes' },
    parks: '16.3 acres of open space',
    links: [city('City notice of the 2022 expansion', 'news/modifications-to-the-treeline-master-plan-and-the-discovery-west-master-plan-effective-2-18-22/'), upload('City newsletter, February 2020', '2025/12/Newsletter_February2020.html')],
  },
}

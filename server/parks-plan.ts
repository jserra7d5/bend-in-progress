import { PARKS_PLAN_URL } from '../shared/links.ts'
import type { Link, LngLat } from '../shared/types.ts'

/**
 * Parks projects that have no page of their own yet, copied by hand in December 2026 from the
 * district's five-year plan, adopted June 2026. Left out: routine upkeep such as roofs and floors,
 * budget lines with no one place, and anything already on the district's project page.
 * Points come from the plan's own maps and the county's park and lot outlines. Update this with each new plan.
 */
export interface ParkPlan {
  slug: string; title: string; kind: string; point: LngLat; text: string
  /** Drop this entry once the district's project page lists something with these words in its name. */
  replacedBy: RegExp
  /** Exactly as the plan words them. */
  start?: string; finish?: string
  /** What the plan sets aside, which can be less than the whole cost. */
  budget?: number
  /** Work the plan says is under way has no stage, because the plan doesn't name one. */
  underWay?: boolean
  /** The plan names an area, not an exact spot. */
  approximate?: boolean
  link: Link
}

const page = (n: number): Link => ({ label: `Parks district five-year plan, page ${n} of the PDF`, url: `${PARKS_PLAN_URL}#page=${n}` })
const NEW_PARK = 'New neighborhood park', TRAIL = 'Trail project', PARK = 'Park project'

export const PARK_PLANS: ParkPlan[] = [
  {
    slug: 'big-sky-bike-park-phase-2', title: 'Big Sky Bike Park phase 2: jumps and sessions zone', kind: PARK, point: [-121.2397, 44.0672], approximate: true, replacedBy: /big sky/i,
    text: 'Phase 1 of the bike park opened in spring 2023. The district says phase 2 will be built in the future, with a slopestyle terrain park, which is a run of jumps, plus a start tower and a sessions zone. It has given no date, and the five-year plan has no money for it.',
    link: { label: 'Big Sky Bike Park on the parks district website', url: 'https://www.bendparksandrec.org/facility/big-sky-bike-park/' },
  },
  {
    slug: 'big-sky-trail-undercrossing', title: 'Big Sky Trail: Highway 20 undercrossing', kind: TRAIL, point: [-121.2515, 44.0549], replacedBy: /undercrossing/i, approximate: true,
    start: 'Winter 2027', finish: 'Fall 2027', budget: 50_000, link: page(48),
    text: 'A trail passing under Highway 20, linking the High Desert Trail to Big Sky Park. The district still needs to find grants and funding with ODOT.',
  },
  {
    slug: 'se-bend-regional-park', title: 'Southeast Bend Regional Park site (Rose Property)', kind: PARK, point: [-121.254, 44.001475], replacedBy: /rose property|se bend regional|southeast bend regional/i,
    start: 'Fall 2026', finish: 'Fall 2027', budget: 4_650_000, link: page(53),
    text: 'The district bought 453 acres here in 2023. The plan covers a zone change, land use work and first ideas for a community park. The land will be held until the park is needed. Most of the money listed has been spent.',
  },
  {
    slug: 'talline-park', title: 'Talline neighborhood park', kind: NEW_PARK, point: [-121.36167, 44.0773], replacedBy: /talline/i, approximate: true, start: 'Spring 2027', finish: 'Spring 2029', budget: 1_767_500, link: page(29),
    text: 'A small neighborhood park and a natural area with trails, inside the Talline subdivision. The land will be donated to the district.',
  },
  {
    slug: 'parkside-place-park', title: 'Parkside Place neighborhood park', kind: NEW_PARK, point: [-121.25246, 44.05273], replacedBy: /parkside/i, budget: 2_096_400, link: page(31),
    text: 'A neighborhood park in the affordable housing area planned between Highway 20 and Bear Creek Road. The district will ask the public what it should include.',
  },
  {
    slug: 'stevens-ranch-park', title: 'Stevens Ranch neighborhood park', kind: NEW_PARK, point: [-121.25656, 44.0322], replacedBy: /stevens/i, approximate: true, start: 'Fall 2028', budget: 1_684_178, link: page(32),
    text: 'A park, trails and open space in the new Stevens Ranch neighborhood. The district will ask the public what it should include.',
  },
  {
    slug: 'constellation-crest-park', title: 'Constellation Crest neighborhood park', kind: NEW_PARK, point: [-121.2977, 44.0144], replacedBy: /constellation/i, approximate: true, budget: 1_175_000, link: page(33),
    text: 'A 2.3-acre neighborhood park and an 11-acre natural area with trails, in the new Constellation Crest subdivision.',
  },
  {
    slug: 'easton-park', title: 'Easton neighborhood park', kind: NEW_PARK, point: [-121.2794, 44.0121], replacedBy: /easton/i, start: 'Summer 2026', finish: 'Summer 2029', budget: 2_128_763, underWay: true, link: page(34),
    text: 'A neighborhood park of about 2 acres in the new Easton subdivision. When the plan was adopted, the district was still working out the land with the developer.',
  },
  {
    slug: 'pinebrook-park', title: 'Pinebrook neighborhood park', kind: NEW_PARK, point: [-121.3204, 44.02014], replacedBy: /pinebrook/i, start: 'Winter 2027', finish: 'Winter 2029', budget: 1_500_000, link: page(36),
    text: 'A neighborhood park on about three acres west of the Parkway. The district has an agreement to buy the land, which still needs land use approval.',
  },
  {
    slug: 'ponderosa-pines-park', title: 'Ponderosa Pines neighborhood park', kind: NEW_PARK, point: [-121.3271, 44.0068], replacedBy: /ponderosa pines/i, approximate: true, start: 'Winter 2031', finish: 'Winter 2033', budget: 580_000, link: page(37),
    text: 'A possible neighborhood park west of Highway 97 and south of Ponderosa Street. The district is working with a developer on the site.',
  },
  {
    slug: 'caldera-ranch-park', title: 'Caldera Ranch neighborhood park', kind: NEW_PARK, point: [-121.2872, 44.0045], replacedBy: /caldera/i, approximate: true, budget: 470_000, link: page(38),
    text: 'A possible neighborhood park south of Knott Road, on land the city wants to add to the urban growth boundary. The plan gives no dates.',
  },
  {
    slug: 'riley-ranch-bridge', title: 'Riley Ranch Nature Reserve bridge', kind: TRAIL, point: [-121.3374, 44.1068], replacedBy: /riley ranch/i, start: 'Winter 2031', finish: 'Summer 2032', budget: 25_000, link: page(40),
    text: 'A bridge over the Deschutes River at the north end of the reserve, for walkers and for maintenance and emergency vehicles. It depends on an easement on the west side. The money in this plan is only a small first part of the cost.',
  },
  {
    slug: 'drt-putnam-riley-ranch', title: 'Deschutes River Trail: Putnam Road to Riley Ranch', kind: TRAIL, point: [-121.34048, 44.09745], replacedBy: /putnam/i, approximate: true, budget: 155_000, link: page(41),
    text: 'A new stretch of the Deschutes River Trail from Putnam Road to the planned Riley Ranch bridge. It is waiting for the district to secure the land.',
  },
  {
    slug: 'drt-kirkaldy-putnam', title: 'Deschutes River Trail: Kirkaldy Court to Putnam Road', kind: TRAIL, point: [-121.346491, 44.091137], replacedBy: /kirkaldy/i, approximate: true, budget: 63_100, link: page(42),
    text: 'Extends the Deschutes River Trail from where it ends now, at Kirkaldy Court, along the irrigation pipeline to Putnam Road. It is waiting for the district to secure the land.',
  },
  {
    slug: 'drt-north-trailhead', title: 'Deschutes River Trail: north trailhead', kind: TRAIL, point: [-121.34772, 44.090056], replacedBy: /north trailhead/i, approximate: true, budget: 320_000, link: page(43),
    text: 'Public parking for trail users near Kirkaldy Court and Putnam Road, where many roads are private. It is waiting for the district to secure the land.',
  },
  {
    slug: 'canal-trail-reed-market-hansen', title: 'Central Oregon Historic Canal Trail: Reed Market Road to Hansen Park', kind: TRAIL, point: [-121.2735, 44.0268], replacedBy: /canal.*hansen|cohct/i, approximate: true, budget: 425_175, link: page(46),
    text: 'Fills the gaps in the canal trail between American Lane and 15th Street, and between Ferguson Road and 27th Street. About 53 landowners would have to grant easements first.',
  },
  {
    slug: 'natural-area-rocher-way', title: 'Natural area purchase near Rocher Way', kind: 'Land purchase', point: [-121.3452, 44.0992], replacedBy: /natural area|rocher/i, approximate: true, finish: 'Winter 2027', budget: 1_700_000, underWay: true, link: page(51),
    text: 'Land the district hopes to buy and protect, running from Rocher Way toward Riley Ranch, with room for future trails. The money is expected to come from grants or contributions.',
  },
  {
    slug: 'pine-nursery-phase-4', title: 'Pine Nursery Park phase 4: two more soccer fields', kind: PARK, point: [-121.26623, 44.09108], replacedBy: /pine nursery.*phase 4/i, link: page(25),
    text: 'Bend FC would design, pay for and build the last two of four fields it leases from the district. The first two were finished in 2020. Timing depends on Bend FC’s funding.',
  },
  {
    slug: 'boyd-acres-shop', title: 'Park services shop on Boyd Acres Road', kind: 'Parks building', point: [-121.29811, 44.086071], replacedBy: /boyd acres/i, finish: 'Fall 2026', budget: 11_150_000, underWay: true, link: page(56),
    text: 'The district is moving its maintenance base into the city’s former utility shop, because its 1980s buildings are too small.',
  },
  {
    slug: 'skyline-fields', title: 'Skyline Sports Complex field renovation', kind: PARK, point: [-121.34124, 44.03953], replacedBy: /skyline/i, budget: 445_688, underWay: true, link: page(57),
    text: 'Regrades and replants Lundgren Field, about three acres, to fix sink holes and uneven ground. Two other fields are already done.',
  },
  {
    slug: 'ponderosa-park-north', title: 'Ponderosa Park north end renovation', kind: PARK, point: [-121.28508, 44.0469], replacedBy: /ponderosa park/i, start: 'Winter 2029', finish: 'Winter 2031', budget: 1_200_000, link: page(59),
    text: 'Looks at new uses for the old skate park, replacing Hal Puddy Field, perhaps with two fields, and rebuilding the parking and paths. The public will be asked for ideas.',
  },
  {
    slug: 'providence-park', title: 'Providence Park renovation', kind: PARK, point: [-121.25789, 44.06079], replacedBy: /providence/i, start: 'Fall 2027', finish: 'Winter 2028', budget: 500_000, link: page(63),
    text: 'Replaces the park’s worn-out watering system and may reduce the amount of lawn.',
  },
  {
    slug: 'stover-park', title: 'Stover Park renovation', kind: PARK, point: [-121.28249, 44.0737], replacedBy: /stover/i, start: 'Fall 2028', finish: 'Winter 2030', budget: 1_200_000, link: page(65),
    text: 'Improves access on the paths and to the ball field, and renovates the playground.',
  },
  {
    // The plan gives two different totals for this one, so none is shown.
    slug: 'old-bend-gym-wall', title: 'Old Bend Gym wall repair', kind: 'Parks building', point: [-121.31701, 44.05592], replacedBy: /old bend gym/i, underWay: true, link: page(66),
    text: 'Replaces the brick wall that holds up the outside stairs of this early 1900s building, matching how it looks now.',
  },
]

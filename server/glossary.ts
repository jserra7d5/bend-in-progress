/** Plain-language explanations of planning jargon. First match wins. */
const EXPLAINERS: [RegExp, string][] = [
  [/pre-application/i, 'An early meeting with city staff to talk through an idea. Nothing has been formally proposed or approved yet.'],
  [/annexation/i, 'A request to bring land into the city limits so it can receive city services and be developed.'],
  [/site plan/i, 'The city checks the layout of buildings, parking, landscaping and access before construction can be permitted.'],
  [/minimum development standards/i, 'A smaller-scale check that a property meets basic city standards, often for a new use in an existing building.'],
  [/middle housing/i, 'Dividing a lot so homes like duplexes, townhomes or cottages can each be sold separately.'],
  [/final plat/i, 'The last mapping step that legally creates new lots after a land division has been approved.'],
  [/subdivision/i, 'Dividing land into four or more lots, usually for new homes, with new streets and utilities.'],
  [/partition/i, 'Dividing one piece of land into two or three lots.'],
  [/replat|property line/i, 'Redrawing existing lot lines.'],
  [/master plan/i, 'A long-range plan for how a large site will be built out over time.'],
  [/conditional use/i, 'A use that is allowed in this zone only if the city finds it fits and sets conditions on it.'],
  [/variance|adjustment/i, 'A request for an exception to a specific rule, such as how close a building sits to the street.'],
  [/waiver of public improvement/i, 'A request not to build something normally required, such as a sidewalk.'],
  [/modification of approval/i, 'A change to a project the city has already approved.'],
  [/extension of approval/i, 'More time to start a project the city has already approved.'],
  [/river design review/i, 'Extra review for projects along the Deschutes River.'],
  [/historic/i, 'Extra review for changes to a historic building or district.'],
  [/right-of-way vacation/i, 'A request for the city to give up a piece of unused street or alley.'],
  [/map amendment|zone change|text amendment|code/i, 'A request to change what the city’s rules allow on this land.'],
  [/similar land use/i, 'The city decides whether a use not listed in the code is close enough to one that is.'],
]
export const explain = (type: string): string | undefined => EXPLAINERS.find(([re]) => re.test(type))?.[1]

const PLAIN_KINDS: [RegExp, string][] = [
  [/whole house|owner-occupied rental/i, 'Short-term rental'],
  [/new structure-historic/i, 'New building in a historic district'],
  [/historic district or property|signs on a historic/i, 'Change to a historic property'],
  [/minor alteration <5,000/i, 'Small site change'],
  [/site plan major alteration/i, 'Major site change'],
  [/site plan new development/i, 'New development'],
  [/site plan no building/i, 'Site work without a building'],
  [/minimum development standards/i, 'Basic standards check'],
  [/river design review/i, 'River design review'],
  [/waiver of public improvement/i, 'Sidewalk or street waiver request'],
  [/middle housing/i, 'Middle housing land division'],
  [/adjustment to development code/i, 'Development code adjustment'],
]
/** Shorter names for the city's longest application types. The filing list keeps the official one. */
export const plainKind = (type: string): string => PLAIN_KINDS.find(([re]) => re.test(type))?.[1] ?? type

/** Routine paperwork that would bury real projects on the map. */
const MINOR_PLANNING = /whole house|owner-occupied|\bsigns?\b|verification|home based|compatibility|temporary|records request|fences?\b|replacement-in-kind|solar panel|tree removal|wireless|exemption|property line/i
export const isMinorPlanning = (type: string): boolean => MINOR_PLANNING.test(type)

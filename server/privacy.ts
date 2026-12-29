/**
 * Applicants and city staff type people's names into titles and descriptions. The records are
 * public, but there is no need to put a homeowner's name on a map, so they are removed as rows are
 * imported and never reach the saved data. This is careful guesswork: it errs toward dropping text.
 */
import { readFileSync } from 'node:fs'

/** Everyday building words, taken from permit text that was written in lower case. Anything else might be a name. */
const PLAIN = new Set(readFileSync(new URL('./plain-words.txt', import.meta.url), 'utf8').split('\n'))
const ABBREVIATIONS = /^(ADU|DADU|HVAC|SFR|SFD|STR|MHLD|LLC|INC|USA|BEND|OREGON|OSSC|ORSC|IRC|IBC|NFPA|PSF|SQFT|AMP|GFCI|EVSE|ESS|PV|TPO|LVL|GLB|OSB|CMU|SDC|ROW|PUE|COO|TCO|MEP|WUI|FSD|MDS|II|III|IV)$/i

function mightNameSomeone(sentence: string, address: string): boolean {
  const own = new Set(address.toLowerCase().match(/[a-z]+/g) ?? [])
  const words = sentence.match(/[A-Za-z][A-Za-z'’]{2,}/g) ?? []
  if (words.some((w) => { const l = w.toLowerCase().replace(/['’]s?$/, ''); return !PLAIN.has(l) && !own.has(l) && !ABBREVIATIONS.test(l) })) return true
  // Surnames that are also words: "Baker Residence".
  return /(?<![.!?]\s)\b(?!New|Existing|Single|Private|Main|Tiny|Primary|Family|Proposed|Attached|Detached|Accessory|Second|Current|Model|Manufactured|The)[A-Z][a-z]+ (Residence|Family|Home|Trust)\b(?! (Dwelling|Residence|Home))/.test(sentence)
}

/** Keep the sentences that are plainly about the work; drop any that might name someone. */
export function scrubHomeText(text: string | null, address: string | null): string | null {
  if (!text) return text
  const kept = withoutContacts(text).replace(/\r/g, '').split(/(?<=[.!?;])\s+|\n+|\s+[-–—]\s+/).filter((s) => s.trim() && !mightNameSomeone(s, address ?? ''))
  return kept.length ? kept.join(' ').replace(/\s+/g, ' ').trim() : null
}

/** Phone numbers, email addresses, and which staff member took the application. */
const withoutContacts = (text: string): string =>
  text.replace(/\b(tech|pe|inspector)\s*:\s*[a-z]+/gi, '').replace(/\bTECH\s+[A-Z]{3,}\b/g, '').replace(/\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g, '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')

/** On business and apartment permits, names of companies matter; only drop sentences that cite a person. */
export const scrubBusinessText = (text: string | null): string | null =>
  text && withoutContacts(text)
    .split(/(?<=[.!?\n])/).filter((s) => !/\b(per|contact|owner|applicant|attn|c\/o|spoke with|approved by)\b\s*:?\s+[A-Z][a-z]+\s+[A-Z][a-z]+/i.test(s) || !/\b[A-Z][a-z]+ [A-Z][a-z]+/.test(s)).join('') || null

const SMALL = /partition|variance|waiver|residence|residential addition|\badu\b|trust|\baddition|remodel|\bdeck\b|\bstrs?\b|short[- ]term|rental|property line|\bp?l[pl]a\b|\bpla\b|lot line|consolidation|annexation|setback|solar|home[- ](occupation|based)|\btent\b|\bmhld\b|middle housing|taxlot|single[- ]family|alteration/i
const ORGANISATION = /church|school|elementary|apartments?|townhomes?|\bclub\b|hospital|st\.? charles|hotel|commercial|center|goodwill|building\b|housing works|\bph(ase)?s? [\divx]+|ranch\b|the forge|project triton|at&t|city of/i

/** Small land-use titles are mostly the applicant's surname. Without one, the app writes "Partition at 123 Main St". */
export const scrubTitle = (title: string | null, type = ''): string | null => (title && (SMALL.test(title) || /middle housing|partition|rental|whole house|property line/i.test(type)) && !ORGANISATION.test(title) ? null : title)

export const isHome = (use: string | null): boolean => !/commercial|industrial|multifamily|n\/a/i.test(use ?? '')

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…' }

export const decodeEntities = (s: string): string =>
  s.replace(/&(#x?[\da-f]+|\w+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole
    const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole
  })

export const stripHtml = (html: string): string =>
  decodeEntities(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/ (?=[.,;:!?)])/g, '').trim()

const KEEP_UPPER = /^(N|S|E|W|NE|NW|SE|SW|US|II|III|IV|LLC|ADU|EV|HVAC|ADA|SF|OSU|COCC|BPRD|ROW|TI|RV|HOA|[A-Z]\d+)$/

/** Turn SHOUTED text into sentence case; leave normal text alone. */
export function unshout(s: string): string {
  const letters = s.replace(/[^a-z]/gi, '')
  const upper = letters.replace(/[^A-Z]/g, '')
  if (letters.length < 6 || upper.length / letters.length < 0.7) return s
  const lowered = s.replace(/[A-Za-z][\w'’]*/g, (w) => (KEEP_UPPER.test(w) ? w : w.toLowerCase()))
  return lowered.replace(/(^|[.!?]\s+)([a-z])/g, (_, lead: string, c: string) => lead + c.toUpperCase())
    .replace(/\bbend\b/g, 'Bend').replace(/\boregon\b/g, 'Oregon').replace(/\bBend[- ]la ?pine\b/g, 'Bend-La Pine')
}

const titleWord = (w: string): string =>
  KEEP_UPPER.test(w) ? w : /^\d+(ST|ND|RD|TH)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()

export const titleCase = (s: string): string => s.replace(/[A-Za-z0-9'’]+/g, titleWord)

/** "0 SE SANTORINI ST, LOT:388, BEND, OR 97702" -> "SE Santorini St, Lot 388" */
export function cleanAddress(raw: string | null | undefined): string | undefined {
  if (!raw || /^(no primary|multiple)/i.test(raw)) return undefined
  const s = raw.replace(/,\s*BEND\b.*$/i, '').replace(/^0+\s+/, '').replace(/:/g, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim()
  return s ? titleCase(s.toUpperCase()) : undefined
}

/** Remove the permit counter's internal notes: "***No Conditions/No Expired*** SN", "TECH: DARCY". */
export function cleanPermitText(raw: string | null | undefined): string {
  if (!raw) return ''
  const s = raw.replace(/\r/g, '')
    .replace(/\*+(?!\s*revis)[^*\n]*\*+[ \t]*(?:[A-Z]{2,3}\b)?/gi, ' ')
    .replace(/\*+\s*(revis[^*\n]*?)[ .]*\*+/gi, ' $1. ').replace(/\*+/g, ' ')
    .replace(/\bPR[A-Z]{2,4}\d{6,}\b/gi, ' ')
    .replace(/^\s*tech\s*:[^\n]*$/gim, ' ')
    .replace(/^\s*\**\s*no (open|expired|conditions?)[^\n]*$/gim, ' ')
    .replace(/^\s*(tenant|project)\s*:[^\n]*\n/i, '')
    .replace(/\b(cob )?water \((water )?meter[^)]*\)|\b(needs|verify|route to|\w+ to) addressing\b( at issuance)?|\bdemo permit (required, )?condition added\b|\bplans reviewed under this permit\b|\bspecial inspection required[^.]*|\bconditions(?=\.?\s*$)|\bconditions (entered|added)( \w+)?|\bnothing expired\b/gi, ' ')
    .replace(/\bsee map for location\b\.?/gi, ' ')
    .replace(/\s+(pe|tech)\s*:\s*[\w ]{2,30}$/i, '')
    .replace(/\s+/g, ' ').replace(/ (?=[.,;])/g, '').replace(/([.,;])[.,;\s]*(?=[.,;])/g, '').replace(/^[\s.,;-]+|[\s,;-]+$/g, '')
  return unshout(s)
}

/** "Tenant: The Forge - Cascade Ice Arena\nTech: …" -> "The Forge - Cascade Ice Arena" */
export function tenantName(raw: string | null | undefined): string | undefined {
  const name = raw?.match(/^\s*(?:tenant|project)\s*:\s*([^\r\n]{3,90})/i)?.[1]?.trim()
  return name ? unshout(name) : undefined
}

export function clip(s: string, max: number): string {
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const sentence = cut.lastIndexOf('. ')
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1)
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

export const isoDay = (ms: number | null | undefined): string | undefined =>
  typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : undefined

/** Only ever hand http(s) links to the browser. */
export function safeUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined
    u.protocol = 'https:'
    return u.href
  } catch { return undefined }
}

export const isTaxlot = (s: string): boolean => /^\d{6}[0-9A-Z]{1,9}$/.test(s)

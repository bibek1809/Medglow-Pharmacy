// What stands on the pack of a product: maker, distributor, country, expiry date, warnings, and lines the team adds itself.
// Kept in the column "details" of catalog_products. Everybody in the team may change them, and customers see all of them.

export type PackDetails = {
  maker?: string
  distributor?: string
  country?: string
  /** Year and month, like 2027-08. */
  expiry?: string
  warnings?: string
  more?: { label: string; value: string }[]
}
/** With the last person who changed them. Only for the team. */
export type SavedDetails = PackDetails & { by?: string; at?: string }

export const MOST_LINES = 15
export const LIMITS = { maker: 200, distributor: 200, country: 60, warnings: 1000, label: 40, value: 500 } as const
const line = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Keeps only what belongs there. Empty fields are left out. */
export function cleanDetails(value: unknown): PackDetails {
  const input = (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>
  const details: PackDetails = {}
  for (const key of ['maker', 'distributor', 'country', 'warnings'] as const) { const words = line(input[key], LIMITS[key]); if (words) details[key] = words }
  if (typeof input.expiry === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(input.expiry)) details.expiry = input.expiry
  const more = (Array.isArray(input.more) ? input.more : []).slice(0, MOST_LINES)
    .map((item) => ({ label: line(item?.label, LIMITS.label), value: line(item?.value, LIMITS.value) })).filter((item) => item.label && item.value)
  if (more.length) details.more = more
  return details
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const expiryText = (expiry: string) => `${MONTHS[Number(expiry.slice(5)) - 1]} ${expiry.slice(0, 4)}`

/** "past" from the first day after the month on the pack, "soon" in the three months before that. */
export function expiryState(expiry: string | undefined, today = new Date()): 'past' | 'soon' | '' {
  if (!expiry) return ''
  const left = Number(expiry.slice(0, 4)) * 12 + Number(expiry.slice(5)) - (today.getFullYear() * 12 + today.getMonth() + 1)
  return left < 0 ? 'past' : left <= 3 ? 'soon' : ''
}

/** The lines for the product page, except the warnings. */
export function detailLines(details: PackDetails | undefined): [string, string][] {
  if (!details) return []
  const lines: [string, string | undefined][] = [['Made by', details.maker], ['Distributor', details.distributor], ['Made in', details.country], ['Expiry date', details.expiry && expiryText(details.expiry)]]
  return [...lines.filter((item): item is [string, string] => Boolean(item[1])), ...(details.more || []).map(({ label, value }): [string, string] => [label, value])]
}

import { del, get, put } from '@vercel/blob'

// What we remember for a signed-in customer, kept in the private Blob store next to the product photos:
//   customers/<customer id>/chat.json      the last chat with GlowMaya
//   customers/<customer id>/delivery.json  the delivery details used last time
// Only app/api/account/cache reads these files, and only for the customer who is signed in.
// app/product-photo serves the photo folders only, so these files can never be opened by address.

export const CACHE_PARTS = ['chat', 'delivery'] as const
export type CachePart = (typeof CACHE_PARTS)[number]
export type SavedMessage = { id: string; text: string; isBot: boolean; slugs: string[] }
export type SavedDelivery = { name: string; phone: string; location: string; landmark: string }

const MAX_MESSAGES = 30
const CUSTOMER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const record = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/** Keeps only words and product names. Prices and photos are added again from the catalogue when the chat is opened. */
export function cleanChat(value: unknown): SavedMessage[] {
  if (!Array.isArray(value)) return []
  return value.slice(-MAX_MESSAGES).flatMap((item): SavedMessage[] => {
    const { id, text: words, isBot, slugs } = record(item)
    const message = text(words, 4000)
    if (!message || id === 'welcome') return []
    return [{
      id: text(id, 60) || crypto.randomUUID(),
      text: message,
      isBot: isBot === true,
      slugs: Array.isArray(slugs) ? slugs.filter((slug): slug is string => typeof slug === 'string' && /^[a-z0-9-]{1,200}$/.test(slug)).slice(0, 8) : [],
    }]
  })
}

export function cleanDelivery(value: unknown): SavedDelivery | null {
  const { name, phone, location, landmark } = record(value)
  const details = { name: text(name, 80), phone: text(phone, 20), location: text(location, 300), landmark: text(landmark, 200) }
  return details.phone || details.location ? details : null
}

function fileName(customerId: string, part: CachePart) {
  if (!CUSTOMER_ID.test(customerId)) throw new Error('Unknown customer id')
  return `customers/${customerId.toLowerCase()}/${part}.json`
}

/** null when nothing is saved yet. */
export async function readCache(customerId: string, part: CachePart): Promise<unknown> {
  const result = await get(fileName(customerId, part), { access: 'private', useCache: false })
  if (!result || result.statusCode !== 200) return null
  return new Response(result.stream).json()
}

/** Every save counts towards the monthly Blob limit of the Vercel plan, so the browser saves only when the customer leaves. */
export async function writeCache(customerId: string, part: CachePart, value: unknown) {
  await put(fileName(customerId, part), JSON.stringify(value), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 })
}

export async function clearCache(customerId: string, part: CachePart) {
  await del(fileName(customerId, part))
}

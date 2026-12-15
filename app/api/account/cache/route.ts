import { getCustomer } from '@/lib/customer'
import { CACHE_PARTS, cleanChat, cleanDelivery, clearCache, readCache, writeCache, type CachePart } from '@/lib/customer-cache'
import { isBlobConfigured } from '@/lib/product-photos'
import { getCachedProducts } from '@/lib/product-search'
import { chatCard } from '@/lib/product-types'

export const dynamic = 'force-dynamic'
const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } }
const MAX_BYTES = 150_000

function answer(body: object, status = 200) {
  return Response.json(body, { status, ...PRIVATE })
}

/** The customer id always comes from the login, never from the request. */
async function open(request: Request) {
  const part = new URL(request.url).searchParams.get('part') as CachePart
  if (!CACHE_PARTS.includes(part)) return { problem: answer({ error: 'Unknown part.' }, 400) }
  const session = await getCustomer()
  if (!session) return { problem: answer({ error: 'Please sign in first.' }, 401) }
  if (!isBlobConfigured() || process.env.CUSTOMER_CACHE === 'off') return { problem: answer({ error: 'Saving is not available.' }, 503) }
  return { part, id: session.user.id }
}

function failed(action: string, error: unknown) {
  console.error(`Customer cache could not be ${action}`, error instanceof Error ? error.message : 'unknown error')
  return answer({ error: 'Saved data is not available right now.' }, 503)
}

export async function GET(request: Request) {
  const { problem, part, id } = await open(request)
  if (problem) return problem
  try {
    const saved = await readCache(id, part)
    if (part === 'delivery') return answer({ delivery: cleanDelivery(saved) })
    const messages = cleanChat(saved)
    const catalogue = messages.some((message) => message.slugs.length) ? new Map((await getCachedProducts()).map((product) => [product.slug, product])) : null
    return answer({
      chat: messages.map(({ slugs, ...message }) => ({ ...message, products: slugs.flatMap((slug) => { const product = catalogue?.get(slug); return product ? [chatCard(product)] : [] }) })),
    })
  } catch (error) { return failed('read', error) }
}

export async function PUT(request: Request) {
  const { problem, part, id } = await open(request)
  if (problem) return problem
  const raw = await request.text()
  if (raw.length > MAX_BYTES) return answer({ error: 'Too much to save.' }, 413)
  let body: { value?: unknown }
  try { body = JSON.parse(raw) } catch { return answer({ error: 'Invalid data.' }, 400) }
  const value = part === 'chat' ? cleanChat(body?.value) : cleanDelivery(body?.value)
  if (!value || (Array.isArray(value) && !value.length)) return answer({ error: 'Nothing to save.' }, 400)
  try {
    await writeCache(id, part, value)
    return answer({ ok: true })
  } catch (error) { return failed('saved', error) }
}

export async function DELETE(request: Request) {
  const { problem, part, id } = await open(request)
  if (problem) return problem
  try {
    await clearCache(id, part)
    return answer({ ok: true })
  } catch (error) { return failed('deleted', error) }
}

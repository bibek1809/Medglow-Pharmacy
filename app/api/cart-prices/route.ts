import { cleanItems } from '@/lib/account'
import { getCachedProducts } from '@/lib/product-search'
import { toCard } from '@/lib/product-types'

export const dynamic = 'force-dynamic'

/** Today's price and stock for the products in a cart. A cart can stay on a phone for weeks. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const wanted = new Set(cleanItems(body?.items).map((item) => item.slug))
  const products = wanted.size ? (await getCachedProducts()).filter((product) => wanted.has(product.slug)).map(toCard) : []
  return Response.json({ products }, { headers: { 'Cache-Control': 'no-store' } })
}

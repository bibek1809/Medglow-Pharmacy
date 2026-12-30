import { getCachedProducts } from '@/lib/product-search'
import { toCard } from '@/lib/product-types'

export const dynamic = 'force-dynamic'

/** The small product cards for the list under the search box. A browser asks for it once, when somebody starts to search. */
export async function GET() {
  return Response.json(
    { products: (await getCachedProducts()).map(toCard) },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } },
  )
}

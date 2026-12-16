import { getProducts } from '@/lib/products'

export const dynamic = 'force-dynamic'

export async function GET() {
  return Response.json(
    { products: (await getProducts()).map((product) => ({ ...product, posCodes: '' })) },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } },
  )
}

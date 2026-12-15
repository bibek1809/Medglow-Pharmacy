import { createAdminClient } from '@/lib/supabase/server'
import type { Product } from '@/lib/product-types'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { data, error } = await createAdminClient()
    .from('catalog_products')
    .select('id,slug,name,brand,category,description,image,price,compare_at_price,in_stock,featured,tags')
    .order('name')
  if (error) return Response.json({ error: 'Product catalogue is temporarily unavailable' }, { status: 503 })
  const products = (data || []).map((item) => ({
    ...item,
    price: item.price === null ? null : Number(item.price),
    compareAtPrice: item.compare_at_price === null ? null : Number(item.compare_at_price),
    inStock: item.in_stock,
  })) as Product[]
  return Response.json({ products }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}

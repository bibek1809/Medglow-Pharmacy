import sourceProducts from '@/data/products.json'
import type { Product } from '@/lib/product-types'

export type { Product, ProductCategory } from '@/lib/product-types'

export const products = sourceProducts as Product[]

export async function getProducts(): Promise<Product[]> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const { data, error } = await createAdminClient()
      .from('catalog_products')
      .select('id,slug,name,brand,category,description,image,price,compare_at_price,in_stock,featured,tags')
      .order('name')
    if (error) return products
    return (data || []).map((item) => ({
      ...item,
      price: item.price === null ? null : Number(item.price),
      compareAtPrice: item.compare_at_price === null ? null : Number(item.compare_at_price),
      inStock: item.in_stock,
    })) as Product[]
  } catch {
    return products
  }
}

export async function getProductBySlug(slug: string) {
  return (await getProducts()).find((product) => product.slug === slug)
}

export function getProductCategories() {
  return [...new Set(products.map((product) => product.category))]
}

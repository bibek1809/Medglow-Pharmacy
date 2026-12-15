import sourceProducts from '@/data/products.json'
import type { Product, ProductDepartment } from '@/lib/product-types'

export type { Product, ProductDepartment } from '@/lib/product-types'

type SourceProduct = {
  id?: unknown
  slug?: unknown
  name?: unknown
  brand?: unknown
  department?: unknown
  category?: unknown
  keyIngredients?: unknown
  size?: unknown
  price?: unknown
  currency?: unknown
  inStock?: unknown
  description?: unknown
  howToUse?: unknown
  image?: unknown
  posCodes?: unknown
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeDepartment(value: unknown): ProductDepartment {
  return text(value).toLowerCase() === 'baby care' ? 'baby-care' : 'skincare'
}

function normalizePrice(value: unknown) {
  if (value === null || value === undefined || value === '') return null
  const price = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
  return Number.isFinite(price) && price >= 0 ? price : null
}

function normalizeSourceProduct(value: SourceProduct): Product | null {
  const id = text(value.id)
  const slug = text(value.slug).toLowerCase()
  const name = text(value.name)
  if (!id || !slug || !name) return null
  return {
    id,
    externalId: id,
    slug,
    name,
    brand: text(value.brand),
    department: normalizeDepartment(value.department),
    category: text(value.category),
    keyIngredients: text(value.keyIngredients),
    size: text(value.size),
    price: normalizePrice(value.price),
    currency: text(value.currency) || 'NPR',
    inStock: value.inStock === true || String(value.inStock).toLowerCase() === 'true',
    description: text(value.description),
    howToUse: text(value.howToUse),
    image: text(value.image),
    posCodes: text(value.posCodes),
    featured: false,
  }
}

export const products = (sourceProducts as SourceProduct[])
  .map(normalizeSourceProduct)
  .filter((product): product is Product => product !== null)

function fromDatabase(item: Record<string, unknown>): Product {
  const department = item.category === 'baby-care' ? 'baby-care' : 'skincare'
  const price = normalizePrice(item.price)
  return {
    id: String(item.id),
    externalId: text(item.external_id) || undefined,
    slug: String(item.slug),
    name: String(item.name),
    brand: text(item.brand),
    department,
    category: text(item.subcategory),
    keyIngredients: text(item.key_ingredients),
    size: text(item.size),
    description: text(item.description),
    howToUse: text(item.how_to_use),
    image: text(item.image),
    price,
    currency: text(item.currency) || 'NPR',
    inStock: item.in_stock === true,
    posCodes: text(item.pos_codes),
    featured: item.featured === true,
  }
}

export async function getProducts(): Promise<Product[]> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const { data, error } = await createAdminClient()
      .from('catalog_products')
      .select('id,external_id,slug,name,brand,category,subcategory,key_ingredients,size,description,how_to_use,image,price,currency,in_stock,pos_codes,featured')
      .order('name')
    if (error || !data?.length) return products
    return data.map((item) => fromDatabase(item as Record<string, unknown>))
  } catch {
    return products
  }
}

export async function getProductBySlug(slug: string) {
  return (await getProducts()).find((product) => product.slug === slug)
}

export function getProductCategories() {
  return [...new Set(products.map((product) => product.department))]
}

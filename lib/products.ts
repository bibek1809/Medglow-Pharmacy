import { cache } from 'react'
import neverDiscounted from '@/data/never-discounted.json'
import sourceProducts from '@/data/products.json'
import smallOfferOnly from '@/data/small-offer-only.json'
import { cleanDetails } from '@/lib/pack-details'
import { NORMAL_PERCENT, offerPrice } from '@/lib/festivals'
import { renewWithin, RETRY } from '@/lib/page-life'
import { isBundledPhoto, needsPhotoCredit, photoKey } from '@/lib/product-photos'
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
  imageSource?: unknown
  posCodes?: unknown
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

/** Hair products are saved under skin care with the type "Hair Care". The website shows them as a department of their own. */
function departmentOf(department: unknown, type: unknown): ProductDepartment {
  if (/^baby[ -]care$/i.test(text(department))) return 'baby-care'
  return /^hair[ -]care$/i.test(text(type)) ? 'hair-care' : 'skincare'
}

function normalizePrice(value: unknown) {
  if (value === null || value === undefined || value === '') return null
  const price = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
  // Whole rupees, so that the price on the page, the cart total and the order always agree.
  return Number.isFinite(price) && price >= 0 ? Math.round(price) : null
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
    department: departmentOf(value.department, value.category),
    category: text(value.category),
    keyIngredients: text(value.keyIngredients),
    size: text(value.size),
    price: normalizePrice(value.price),
    currency: text(value.currency) || 'NPR',
    inStock: value.inStock === true || String(value.inStock).toLowerCase() === 'true',
    description: text(value.description),
    howToUse: text(value.howToUse),
    image: text(value.image),
    imageSource: text(value.imageSource) || undefined,
    posCodes: text(value.posCodes),
    featured: false,
  }
}

export const products = (sourceProducts as SourceProduct[])
  .map(normalizeSourceProduct)
  .filter((product): product is Product => product !== null)

const fileProductsByKey = new Map<string, Product>()
for (const product of products) {
  fileProductsByKey.set(product.slug, product)
  if (product.externalId) fileProductsByKey.set(product.externalId, product)
}

function fromDatabase(item: Record<string, unknown>): Product {
  const department = departmentOf(item.category, item.subcategory)
  const price = normalizePrice(item.price)
  // Products imported before photos existed have no image in the database: use the bundled photo.
  const fallback = fileProductsByKey.get(text(item.external_id)) || fileProductsByKey.get(String(item.slug))
  const savedImage = text(item.image)
  // Ignore links to photos that were taken out of the website (old bundled files, and open photos without a credit source).
  const removed = (isBundledPhoto(savedImage) && savedImage !== fallback?.image) || (needsPhotoCredit(savedImage) && !fallback?.imageSource)
  const dbImage = removed ? '' : savedImage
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
    image: dbImage || fallback?.image || '',
    imageSource: !dbImage || needsPhotoCredit(dbImage) ? fallback?.imageSource : undefined,
    price,
    currency: text(item.currency) || 'NPR',
    inStock: item.in_stock === true,
    posCodes: text(item.pos_codes),
    featured: item.featured === true,
    details: cleanDetails(item.details),
  }
}

/** Uses the photo that is named like the product, unless another photo was chosen for the product in Admin. */
async function withPhotos(list: Product[]) {
  const { getStoredPhotos, quickAddress } = await import('@/lib/stored-photos')
  const photos = (await getStoredPhotos()).products
  return list.map((product) => {
    const linked = product.image.startsWith('/product-photo/products/')
    if (product.image && !linked && !isBundledPhoto(product.image)) return product
    const file = fileProductsByKey.get(product.slug) || (product.externalId ? fileProductsByKey.get(product.externalId) : undefined)
    const photo = photos[photoKey(product.slug)] || photos[photoKey(product.name)]
    if (photo && (!photo.open || file?.imageSource)) return { ...product, image: quickAddress(photo.url), imageSource: photo.open ? file?.imageSource : undefined }
    return linked || isBundledPhoto(product.image) ? { ...product, image: '', imageSource: undefined } : product
  })
}

const FULL_PRICE = new Set<string>(neverDiscounted)
const SMALL_OFFER = new Set<string>(smallOfferOnly)
/**
 * A bigger offer is only for products that were checked against it at their price in data/products.json. All others keep
 * the small one: new products, products whose price was lowered in Admin, and the ones in data/small-offer-only.json.
 */
function percentFor(product: Product, chosen: number) {
  if (chosen <= NORMAL_PERCENT) return chosen
  const checked = fileProductsByKey.get(product.slug)?.price
  return !SMALL_OFFER.has(product.slug) && checked && product.price !== null && product.price >= checked ? chosen : NORMAL_PERCENT
}
/** During a festival almost everything costs less: 2 to 2.5 percent, or what the team chose. Products with a very small margin are left out. */
async function withFestivalPrices(list: Product[]) {
  const { getFestival } = await import('@/lib/festival-store')
  const festival = await getFestival()
  if (festival?.mode !== 'on') return list
  return list.map((product) => {
    const price = FULL_PRICE.has(product.slug) ? null : offerPrice(product.price, product.slug, festival.key, percentFor(product, festival.percent))
    return price === null || product.price === null ? product : { ...product, price, oldPrice: product.price }
  })
}

/** The live product list. One page asks for it several times, so it is read once per visit. */
export const getProducts = cache(async (): Promise<Product[]> => withFestivalPrices(await withPhotos(await readProducts())))

/** The last list that came from the database. If the database does not answer, this is better than the built-in list, which can have older prices. */
let lastGood: Product[] | null = null

async function readProducts(): Promise<Product[]> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const db = createAdminClient()
    const rows: Record<string, unknown>[] = []
    // Supabase returns at most 1000 rows at a time.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db
        .from('catalog_products')
        .select('*') // no list of columns, so the shop also opens while a new column is still missing
        .order('name')
        .order('id')
        .range(from, from + 999)
      if (error) throw new Error(error.message)
      rows.push(...((data || []) as Record<string, unknown>[]))
      if (!data || data.length < 1000) break
    }
    if (!rows.length) { await renewWithin(RETRY); return products }
    lastGood = rows.map(fromDatabase)
    return lastGood
  } catch (error) {
    console.error('Products could not be read from the database', error instanceof Error ? error.message : 'unknown error')
    await renewWithin(RETRY)
    return lastGood || products
  }
}

export async function getProductBySlug(slug: string) {
  return (await getProducts()).find((product) => product.slug === slug)
}

export function getProductCategories() {
  return [...new Set(products.map((product) => product.department))]
}
